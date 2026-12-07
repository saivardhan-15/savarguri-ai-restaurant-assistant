from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException

from app.database import get_connection
from app.dependencies import (
    get_optional_current_customer,
    hash_guest_session_token,
)
from app.schemas import CartItemAddRequest, CartItemUpdateRequest


router = APIRouter()


# ==========================================
# SHARED SHOPPING CART
# ==========================================

def get_cart_owner(current_customer, guest_session_token):
    if current_customer is not None:
        return {
            "customer_id": current_customer["id"],
            "guest_session_token_hash": None
        }

    if not guest_session_token or not 32 <= len(guest_session_token) <= 200:
        raise HTTPException(
            status_code=401,
            detail="A valid guest session or customer login is required."
        )

    return {
        "customer_id": None,
        "guest_session_token_hash": hash_guest_session_token(
            guest_session_token
        )
    }


def get_or_create_cart(connection, owner):
    now = datetime.now(timezone.utc).isoformat()

    if owner["customer_id"] is not None:
        row = connection.execute("""
            INSERT INTO carts (customer_id, created_at, updated_at)
            VALUES (%s, %s, %s)
            ON CONFLICT (customer_id) WHERE customer_id IS NOT NULL
            DO UPDATE SET updated_at = EXCLUDED.updated_at
            RETURNING id
        """, (
            owner["customer_id"], now, now
        )).fetchone()

    else:
        row = connection.execute("""
            INSERT INTO carts (
                guest_session_token_hash,
                created_at,
                updated_at
            )
            VALUES (%s, %s, %s)
            ON CONFLICT (guest_session_token_hash)
                WHERE guest_session_token_hash IS NOT NULL
            DO UPDATE SET updated_at = EXCLUDED.updated_at
            RETURNING id
        """, (
            owner["guest_session_token_hash"], now, now
        )).fetchone()

    return row["id"]


def build_cart_response(connection, cart_id):
    rows = connection.execute("""
        SELECT
            m.external_id,
            m.product_name,
            m.provider_name,
            m.source_price,
            m.image_url,
            m.is_available,
            ci.quantity
        FROM cart_items ci
        JOIN menu_items m ON m.id = ci.menu_item_id
        WHERE ci.cart_id = %s
        ORDER BY ci.created_at, ci.id
    """, (cart_id,)).fetchall()

    items = []
    subtotal = 0.0
    item_count = 0

    for row in rows:
        price = (
            float(row["source_price"])
            if row["source_price"] is not None
            else None
        )

        line_total = (
            round(price * row["quantity"], 2)
            if price is not None
            else None
        )

        if line_total is not None:
            subtotal += line_total

        item_count += row["quantity"]

        items.append({
            "external_id": row["external_id"],
            "product_name": row["product_name"],
            "provider_name": row["provider_name"],
            "source_price": price,
            "image_url": row["image_url"],
            "is_available": bool(row["is_available"]),
            "quantity": row["quantity"],
            "line_total": line_total
        })

    return {
        "success": True,
        "items": items,
        "item_count": item_count,
        "subtotal": round(subtotal, 2),
        "currency": "INR"
    }


@router.get("/api/cart")
def get_cart(
    current_customer=Depends(get_optional_current_customer),
    guest_session_token: Optional[str] = Header(
        default=None,
        alias="X-Guest-Session"
    )
):
    owner = get_cart_owner(current_customer, guest_session_token)

    with get_connection() as connection:
        cart_id = get_or_create_cart(connection, owner)
        return build_cart_response(connection, cart_id)


@router.post("/api/cart/items")
def add_cart_item(
    item_data: CartItemAddRequest,
    current_customer=Depends(get_optional_current_customer),
    guest_session_token: Optional[str] = Header(
        default=None,
        alias="X-Guest-Session"
    )
):
    owner = get_cart_owner(current_customer, guest_session_token)

    with get_connection() as connection:
        cart_id = get_or_create_cart(connection, owner)

        product = connection.execute("""
            SELECT id, product_name, source_price, is_available
            FROM menu_items
            WHERE external_id = %s
        """, (item_data.external_id.strip(),)).fetchone()

        if product is None:
            raise HTTPException(
                status_code=404,
                detail="Menu item not found."
            )

        if not product["is_available"]:
            raise HTTPException(
                status_code=400,
                detail=f"{product['product_name']} is currently unavailable."
            )

        if product["source_price"] is None or float(product["source_price"]) < 0:
            raise HTTPException(
                status_code=400,
                detail=f"Price unavailable for {product['product_name']}."
            )

        existing = connection.execute("""
            SELECT quantity
            FROM cart_items
            WHERE cart_id = %s AND menu_item_id = %s
        """, (cart_id, product["id"])).fetchone()

        new_quantity = item_data.quantity

        if existing:
            new_quantity += existing["quantity"]

        if new_quantity > 50:
            raise HTTPException(
                status_code=400,
                detail="Maximum quantity allowed per product is 50."
            )

        now = datetime.now(timezone.utc).isoformat()

        connection.execute("""
            INSERT INTO cart_items (
                cart_id, menu_item_id, quantity, created_at, updated_at
            )
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (cart_id, menu_item_id)
            DO UPDATE SET
                quantity = EXCLUDED.quantity,
                updated_at = EXCLUDED.updated_at
        """, (
            cart_id, product["id"], new_quantity, now, now
        ))

        return build_cart_response(connection, cart_id)


@router.patch("/api/cart/items/{external_id}")
def update_cart_item(
    external_id: str,
    item_data: CartItemUpdateRequest,
    current_customer=Depends(get_optional_current_customer),
    guest_session_token: Optional[str] = Header(
        default=None,
        alias="X-Guest-Session"
    )
):
    owner = get_cart_owner(current_customer, guest_session_token)

    with get_connection() as connection:
        cart_id = get_or_create_cart(connection, owner)

        result = connection.execute("""
            UPDATE cart_items ci
            SET quantity = %s,
                updated_at = %s
            FROM menu_items m
            WHERE ci.cart_id = %s
              AND ci.menu_item_id = m.id
              AND m.external_id = %s
            RETURNING ci.id
        """, (
            item_data.quantity,
            datetime.now(timezone.utc).isoformat(),
            cart_id,
            external_id.strip()
        )).fetchone()

        if result is None:
            raise HTTPException(
                status_code=404,
                detail="This item is not in your cart."
            )

        return build_cart_response(connection, cart_id)


@router.delete("/api/cart/items/{external_id}")
def remove_cart_item(
    external_id: str,
    current_customer=Depends(get_optional_current_customer),
    guest_session_token: Optional[str] = Header(
        default=None,
        alias="X-Guest-Session"
    )
):
    owner = get_cart_owner(current_customer, guest_session_token)

    with get_connection() as connection:
        cart_id = get_or_create_cart(connection, owner)

        result = connection.execute("""
            DELETE FROM cart_items ci
            USING menu_items m
            WHERE ci.cart_id = %s
              AND ci.menu_item_id = m.id
              AND m.external_id = %s
            RETURNING ci.id
        """, (cart_id, external_id.strip())).fetchone()

        if result is None:
            raise HTTPException(
                status_code=404,
                detail="This item is not in your cart."
            )

        return build_cart_response(connection, cart_id)


@router.delete("/api/cart")
def clear_cart(
    current_customer=Depends(get_optional_current_customer),
    guest_session_token: Optional[str] = Header(
        default=None,
        alias="X-Guest-Session"
    )
):
    owner = get_cart_owner(current_customer, guest_session_token)

    with get_connection() as connection:
        cart_id = get_or_create_cart(connection, owner)

        connection.execute("""
            DELETE FROM cart_items
            WHERE cart_id = %s
        """, (cart_id,))

        return build_cart_response(connection, cart_id)
