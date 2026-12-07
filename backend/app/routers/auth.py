from datetime import datetime, timezone
import re

import psycopg
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_connection
from app.auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_customer,
)
from app.schemas import (
    CustomerRegisterRequest,
    CustomerLoginRequest,
)

router = APIRouter()


# ==========================================
# CUSTOMER REGISTRATION
# ==========================================

@router.post("/api/auth/register", status_code=201)
def register_customer(customer_data: CustomerRegisterRequest):

    full_name = customer_data.full_name.strip()
    email = customer_data.email.strip().lower()
    phone = customer_data.phone.strip() if customer_data.phone else None

    if len(full_name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid full name."
        )

    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid email address."
        )

    if phone and len(phone) < 7:
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid phone number."
        )

    connection = get_connection()

    try:
        now = datetime.now(timezone.utc).isoformat()

        cursor = connection.execute(
            """
            INSERT INTO customers (
                full_name,
                email,
                password_hash,
                phone,
                role,
                is_active,
                created_at,
                updated_at
            )
            VALUES (%s, %s, %s, %s, 'customer', 1, %s, %s)
            RETURNING id
""",
            (
                full_name,
                email,
                hash_password(customer_data.password),
                phone,
                now,
                now
            )
        )

        connection.commit()

        customer_id = cursor.fetchone()["id"]
        token = create_access_token(customer_id)

        return {
            "success": True,
            "message": "Customer account created successfully.",
            "access_token": token,
            "token_type": "bearer",
            "customer": {
                "id": customer_id,
                "full_name": full_name,
                "email": email,
                "phone": phone,
                "role": "customer"
            }
        }

    except psycopg.IntegrityError:
        connection.rollback()

        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists."
        )

    finally:
        connection.close()


# ==========================================
# CUSTOMER LOGIN
# ==========================================

@router.post("/api/auth/login")
def login_customer(login_data: CustomerLoginRequest):

    email = login_data.email.strip().lower()
    connection = get_connection()

    try:
        customer = connection.execute(
            """
            SELECT
                id,
                full_name,
                email,
                password_hash,
                phone,
                role,
                is_active
            FROM customers
            WHERE email = %s
            """,
            (email,)
        ).fetchone()

        if customer is None or not verify_password(
            login_data.password,
            customer["password_hash"]
        ):
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password."
            )

        if not customer["is_active"]:
            raise HTTPException(
                status_code=403,
                detail="This account is currently inactive."
            )

        token = create_access_token(customer["id"])

        return {
            "success": True,
            "message": "Login successful.",
            "access_token": token,
            "token_type": "bearer",
            "customer": {
                "id": customer["id"],
                "full_name": customer["full_name"],
                "email": customer["email"],
                "phone": customer["phone"],
                "role": customer["role"]
            }
        }

    finally:
        connection.close()


# ==========================================
# GET LOGGED-IN CUSTOMER PROFILE
# ==========================================

@router.get("/api/customers/me")
def get_my_profile(
    current_customer=Depends(get_current_customer)
):
    return {
        "success": True,
        "customer": current_customer
    }

