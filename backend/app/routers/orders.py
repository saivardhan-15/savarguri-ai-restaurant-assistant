import re
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from app.auth import get_current_customer
from app.database import get_connection
from app.dependencies import get_optional_current_customer
from app.schemas import OrderCreateRequest


router = APIRouter()


# PLACE CUSTOMER ORDER
# ==========================================

@router.post("/api/orders", status_code=201)
def create_order(
    order_data: OrderCreateRequest,
    current_customer=Depends(get_optional_current_customer)
):

    connection = get_connection()

    try:
        customer_name = order_data.customer_name.strip()
        customer_email = order_data.customer_email.strip().lower()
        customer_phone = order_data.customer_phone.strip()

        customer_id = None

        if current_customer is not None:
            customer_id = current_customer["id"]
            customer_name = current_customer["full_name"]
            customer_email = current_customer["email"]
            customer_phone = current_customer["phone"] or customer_phone

        # Resolve saved addresses from the authenticated customer's records.
        saved_address = None

        if order_data.saved_address_id is not None:
            if current_customer is None:
                raise HTTPException(
                    status_code=401,
                    detail="Please log in to use a saved address."
                )

            saved_address = connection.execute("""
                SELECT
                    id, label, recipient_name, phone, address_line,
                    city, state, postal_code, delivery_notes,
                    house_building, street, locality, landmark
                FROM customer_addresses
                WHERE id = %s AND customer_id = %s
            """, (
                order_data.saved_address_id,
                current_customer["id"]
            )).fetchone()

            if not saved_address:
                raise HTTPException(
                    status_code=404,
                    detail="Saved address not found."
                )

            customer_name = saved_address["recipient_name"]
            customer_phone = saved_address["phone"]
            address_line = saved_address["address_line"]
            city = saved_address["city"]
            state = saved_address["state"]
            postal_code = saved_address["postal_code"]
            delivery_notes = saved_address["delivery_notes"]

            delivery_address_label = saved_address["label"]
            delivery_house_building = saved_address["house_building"]
            delivery_street = saved_address["street"]
            delivery_locality = saved_address["locality"]
            delivery_landmark = saved_address["landmark"]

        else:
            address_line = order_data.address_line.strip()
            city = order_data.city.strip()
            state = order_data.state.strip()
            postal_code = order_data.postal_code.strip()
            delivery_notes = order_data.delivery_notes

            delivery_address_label = None
            delivery_house_building = None
            delivery_street = None
            delivery_locality = None
            delivery_landmark = None

        if not re.fullmatch(
            r"[^@\s]+@[^@\s]+\.[^@\s]+",
            customer_email
        ):
            raise HTTPException(
                status_code=400,
                detail="Please provide a valid email address."
            )

        requested_items = {}

        for item in order_data.items:
            external_id = item.external_id.strip()

            requested_items[external_id] = (
                requested_items.get(external_id, 0)
                + item.quantity
            )

        if any(quantity > 50 for quantity in requested_items.values()):
            raise HTTPException(
                status_code=400,
                detail="Maximum quantity allowed per product is 50."
            )

        # psycopg starts the transaction with the first SQL statement.

        order_items = []
        subtotal = 0.0

        for external_id, quantity in requested_items.items():

            product = connection.execute("""
                SELECT
                    id,
                    external_id,
                    provider_name,
                    product_name,
                    source_price,
                    image_url,
                    is_available
                FROM menu_items
                WHERE external_id = %s
            """, (external_id,)).fetchone()

            if not product:
                raise HTTPException(
                    status_code=404,
                    detail=f"Product not found: {external_id}"
                )

            if not product["is_available"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"{product['product_name']} is currently unavailable."
                )

            if product["source_price"] is None:
                raise HTTPException(
                    status_code=400,
                    detail=f"Price unavailable for {product['product_name']}."
                )

            unit_price = float(product["source_price"])

            if unit_price < 0:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid product price."
                )

            line_total = round(unit_price * quantity, 2)
            subtotal += line_total

            order_items.append({
                "menu_item_id": product["id"],
                "external_id": product["external_id"],
                "product_name": product["product_name"],
                "provider_name": product["provider_name"],
                "image_url": product["image_url"],
                "unit_price": unit_price,
                "quantity": quantity,
                "line_total": line_total
            })

        subtotal = round(subtotal, 2)

        delivery_fee = 0.0
        total_amount = round(subtotal + delivery_fee, 2)

        now = datetime.now(timezone.utc).isoformat()

        order_number = (
            "SG-"
            + datetime.now(timezone.utc).strftime("%Y%m%d")
            + "-"
            + secrets.token_hex(4).upper()
        )

        cursor = connection.execute("""
            INSERT INTO orders (
                order_number,
                customer_name,
                customer_email,
                customer_phone,
                address_line,
                city,
                state,
                postal_code,
                delivery_notes,
                saved_address_id,
                delivery_address_label,
                delivery_house_building,
                delivery_street,
                delivery_locality,
                delivery_landmark,
                subtotal,
                delivery_fee,
                total_amount,
                order_status,
                payment_method,
                payment_status,
                created_at,
                updated_at,
                customer_id
            )
            VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s
            )
            RETURNING id
""", (
            order_number,
            customer_name,
            customer_email,
            customer_phone,
            address_line,
            city,
            state,
            postal_code,
            delivery_notes,
            saved_address["id"] if saved_address else None,
            delivery_address_label,
            delivery_house_building,
            delivery_street,
            delivery_locality,
            delivery_landmark,
            subtotal,
            delivery_fee,
            total_amount,
            "placed",
            "simulated",
            "simulated",
            now,
            now,
            customer_id
        ))

        order_id = cursor.fetchone()["id"]

        for item in order_items:
            connection.execute("""
                INSERT INTO order_items (
                    order_id,
                    menu_item_id,
                    external_id,
                    product_name,
                    provider_name,
                    image_url,
                    unit_price,
                    quantity,
                    line_total
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                order_id,
                item["menu_item_id"],
                item["external_id"],
                item["product_name"],
                item["provider_name"],
                item["image_url"],
                item["unit_price"],
                item["quantity"],
                item["line_total"]
            ))

        connection.commit()

        return {
            "success": True,
            "message": "Your order has been placed successfully!",
            "order": {
                "order_number": order_number,
                "order_status": "placed",
                "payment_method": "simulated",
                "payment_status": "simulated",
                "customer_name": customer_name,
                "customer_email": customer_email,
                "customer_phone": customer_phone,
                "address_line": address_line,
                "city": city,
                "state": state,
                "postal_code": postal_code,
                "delivery_notes": delivery_notes,
                "saved_address_id": saved_address["id"] if saved_address else None,
                "delivery_address_label": delivery_address_label,
                "delivery_house_building": delivery_house_building,
                "delivery_street": delivery_street,
                "delivery_locality": delivery_locality,
                "delivery_landmark": delivery_landmark,
                "subtotal": subtotal,
                "delivery_fee": delivery_fee,
                "total_amount": total_amount,
                "created_at": now,
                "items": order_items
            }
        }

    except HTTPException:
        connection.rollback()
        raise

    except Exception:
        connection.rollback()

        raise HTTPException(
            status_code=500,
            detail="Could not place order."
        )

    finally:
        connection.close()


# ==========================================
# GET LOGGED-IN CUSTOMER ORDER HISTORY
# ==========================================

@router.get("/api/orders/my")
def get_my_orders(
    current_customer=Depends(get_current_customer)
):

    connection = get_connection()

    try:
        orders = connection.execute(
            """
            SELECT
                id,
                order_number,
                subtotal,
                delivery_fee,
                total_amount,
                order_status,
                payment_method,
                payment_status,
                created_at,
                updated_at
            FROM orders
            WHERE customer_id = %s
            ORDER BY created_at DESC, id DESC
            """,
            (current_customer["id"],)
        ).fetchall()

        order_history = []

        for order in orders:
            order_data = dict(order)
            order_id = order_data.pop("id")

            items = connection.execute(
                """
                SELECT
                    external_id,
                    product_name,
                    provider_name,
                    image_url,
                    unit_price,
                    quantity,
                    line_total
                FROM order_items
                WHERE order_id = %s
                ORDER BY id
                """,
                (order_id,)
            ).fetchall()

            order_data["items"] = [
                dict(item) for item in items
            ]

            order_history.append(order_data)

        return {
            "success": True,
            "customer_id": current_customer["id"],
            "total_orders": len(order_history),
            "orders": order_history
        }

    finally:
        connection.close()


# ==========================================
# GET ORDER DETAILS
# ==========================================

@router.get("/api/orders/{order_number}")
def get_order(
    order_number: str,
    current_customer=Depends(get_optional_current_customer)
):

    # Guest order lookup is disabled to protect personal information.
    # Logged-in customers and admins can still access authorized orders.

    if current_customer is None:
        raise HTTPException(
            status_code=404,
            detail="Order not found."
        )

    connection = get_connection()

    try:
        order = connection.execute("""
            SELECT
                id,
                order_number,
                customer_name,
                customer_email,
                customer_phone,
                address_line,
                city,
                state,
                postal_code,
                delivery_notes,
                subtotal,
                delivery_fee,
                total_amount,
                order_status,
                payment_method,
                payment_status,
                created_at,
                updated_at,
                customer_id
            FROM orders
            WHERE order_number = %s
        """, (order_number,)).fetchone()

        if not order:
            raise HTTPException(
                status_code=404,
                detail="Order not found."
            )

        is_owner = (
            current_customer["id"] == order["customer_id"]
        )

        is_admin = (
            current_customer["role"] == "admin"
        )

        if not is_owner and not is_admin:
            raise HTTPException(
                status_code=404,
                detail="Order not found."
            )

        items = connection.execute("""
            SELECT
                external_id,
                product_name,
                provider_name,
                image_url,
                unit_price,
                quantity,
                line_total
            FROM order_items
            WHERE order_id = %s
            ORDER BY id
        """, (order["id"],)).fetchall()

        result = dict(order)
        result.pop("id")
        result.pop("customer_id", None)

        result["items"] = [
            dict(item) for item in items
        ]

        return {
            "success": True,
            "order": result
        }

    finally:
        connection.close()

# ==========================================
