import os
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pwdlib import PasswordHash

import psycopg
from app.database import get_connection


# Load environment variables from backend/.env
BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(BACKEND_DIR, ".env"))


# JWT configuration
SECRET_KEY = os.getenv("JWT_SECRET_KEY")
ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(
    os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
)

if not SECRET_KEY:
    raise RuntimeError(
        "JWT_SECRET_KEY is missing. Add it to backend/.env"
    )


# Password hashing
password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Convert a plain-text password into a secure password hash."""
    return password_hash.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    """Verify a password against its stored hash."""
    return password_hash.verify(password, hashed_password)


# Read JWT tokens from Authorization: Bearer header
bearer_scheme = HTTPBearer()


def create_access_token(customer_id: int) -> str:
    """Create a signed JWT access token for a customer."""

    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(customer_id),
        "exp": expires_at,
    }

    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_customer(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)
):
    """Validate JWT and return the authenticated customer."""

    token = credentials.credentials

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )

        customer_id = payload.get("sub")

        if not customer_id:
            raise credentials_exception

        customer_id = int(customer_id)

    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise credentials_exception

    connection = get_connection()

    try:
        customer = connection.execute(
            """
            SELECT id, full_name, email, phone, role, is_active
            FROM customers
            WHERE id = %s
            """,
            (customer_id,),
        ).fetchone()

        if customer is None or not customer["is_active"]:
            raise credentials_exception

        return dict(customer)

    finally:
        connection.close()


def require_admin(current_customer=Depends(get_current_customer)):
    """Allow access only to authenticated administrators."""

    if current_customer["role"] != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )

    return current_customer