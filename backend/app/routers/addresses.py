from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from app.auth import get_current_customer
from app.database import get_connection
from app.schemas import AddressCreateRequest, AddressUpdateRequest


router = APIRouter()


ADDRESS_FIELDS = """
    id, label, recipient_name, phone,
    house_building, street, locality, landmark,
    address_line, city, state, postal_code,
    delivery_notes, is_default, created_at, updated_at
"""


def build_address_line(data):
    parts = [
        data.house_building.strip(),
        data.street.strip(),
        data.locality.strip(),
    ]
    if data.landmark and data.landmark.strip():
        parts.append("Near " + data.landmark.strip())
    return ", ".join(parts)


def address_response(row):
    result = dict(row)
    result["is_default"] = bool(result["is_default"])
    return result


@router.get("/api/addresses")
def list_my_addresses(
    current_customer=Depends(get_current_customer)
):
    with get_connection() as connection:
        rows = connection.execute(f"""
            SELECT {ADDRESS_FIELDS}
            FROM customer_addresses
            WHERE customer_id = %s
            ORDER BY is_default DESC, created_at DESC, id DESC
        """, (current_customer["id"],)).fetchall()

    return {
        "success": True,
        "addresses": [address_response(row) for row in rows]
    }


@router.post("/api/addresses", status_code=201)
def create_my_address(
    address_data: AddressCreateRequest,
    current_customer=Depends(get_current_customer)
):
    customer_id = current_customer["id"]
    now = datetime.now(timezone.utc).isoformat()
    address_line = build_address_line(address_data)

    with get_connection() as connection:
        existing = connection.execute("""
            SELECT id
            FROM customer_addresses
            WHERE customer_id = %s
            LIMIT 1
        """, (customer_id,)).fetchone()

        make_default = address_data.is_default or existing is None

        if make_default:
            connection.execute("""
                UPDATE customer_addresses
                SET is_default = 0, updated_at = %s
                WHERE customer_id = %s
            """, (now, customer_id))

        row = connection.execute("""
            INSERT INTO customer_addresses (
                customer_id, label, recipient_name, phone,
                house_building, street, locality, landmark,
                address_line, city, state, postal_code,
                delivery_notes, is_default, created_at, updated_at
            )
            VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s, %s, %s
            )
            RETURNING
                id, label, recipient_name, phone,
                house_building, street, locality, landmark,
                address_line, city, state, postal_code,
                delivery_notes, is_default, created_at, updated_at
        """, (
            customer_id,
            address_data.label,
            address_data.recipient_name.strip(),
            address_data.phone.strip(),
            address_data.house_building.strip(),
            address_data.street.strip(),
            address_data.locality.strip(),
            address_data.landmark.strip() if address_data.landmark else None,
            address_line,
            address_data.city.strip(),
            address_data.state.strip(),
            address_data.postal_code.strip(),
            address_data.delivery_notes,
            1 if make_default else 0,
            now,
            now,
        )).fetchone()

    return {
        "success": True,
        "message": "Address saved successfully.",
        "address": address_response(row)
    }


@router.put("/api/addresses/{address_id}")
def update_my_address(
    address_id: int,
    address_data: AddressUpdateRequest,
    current_customer=Depends(get_current_customer)
):
    customer_id = current_customer["id"]
    now = datetime.now(timezone.utc).isoformat()
    address_line = build_address_line(address_data)

    with get_connection() as connection:
        existing = connection.execute("""
            SELECT id
            FROM customer_addresses
            WHERE id = %s AND customer_id = %s
        """, (address_id, customer_id)).fetchone()

        if existing is None:
            raise HTTPException(status_code=404, detail="Address not found.")

        if address_data.is_default:
            connection.execute("""
                UPDATE customer_addresses
                SET is_default = 0, updated_at = %s
                WHERE customer_id = %s
            """, (now, customer_id))

        row = connection.execute("""
            UPDATE customer_addresses
            SET
                label = %s,
                recipient_name = %s,
                phone = %s,
                house_building = %s,
                street = %s,
                locality = %s,
                landmark = %s,
                address_line = %s,
                city = %s,
                state = %s,
                postal_code = %s,
                delivery_notes = %s,
                is_default = %s,
                updated_at = %s
            WHERE id = %s AND customer_id = %s
            RETURNING
                id, label, recipient_name, phone,
                house_building, street, locality, landmark,
                address_line, city, state, postal_code,
                delivery_notes, is_default, created_at, updated_at
        """, (
            address_data.label,
            address_data.recipient_name.strip(),
            address_data.phone.strip(),
            address_data.house_building.strip(),
            address_data.street.strip(),
            address_data.locality.strip(),
            address_data.landmark.strip() if address_data.landmark else None,
            address_line,
            address_data.city.strip(),
            address_data.state.strip(),
            address_data.postal_code.strip(),
            address_data.delivery_notes,
            1 if address_data.is_default else 0,
            now,
            address_id,
            customer_id,
        )).fetchone()

    return {
        "success": True,
        "message": "Address updated successfully.",
        "address": address_response(row)
    }


@router.patch("/api/addresses/{address_id}/default")
def set_default_address(
    address_id: int,
    current_customer=Depends(get_current_customer)
):
    customer_id = current_customer["id"]
    now = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:
        existing = connection.execute("""
            SELECT id
            FROM customer_addresses
            WHERE id = %s AND customer_id = %s
        """, (address_id, customer_id)).fetchone()

        if existing is None:
            raise HTTPException(status_code=404, detail="Address not found.")

        connection.execute("""
            UPDATE customer_addresses
            SET is_default = 0, updated_at = %s
            WHERE customer_id = %s
        """, (now, customer_id))

        connection.execute("""
            UPDATE customer_addresses
            SET is_default = 1, updated_at = %s
            WHERE id = %s AND customer_id = %s
        """, (now, address_id, customer_id))

    return {"success": True, "message": "Default address updated."}


@router.delete("/api/addresses/{address_id}")
def delete_my_address(
    address_id: int,
    current_customer=Depends(get_current_customer)
):
    customer_id = current_customer["id"]
    now = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:
        existing = connection.execute("""
            SELECT id, is_default
            FROM customer_addresses
            WHERE id = %s AND customer_id = %s
        """, (address_id, customer_id)).fetchone()

        if existing is None:
            raise HTTPException(status_code=404, detail="Address not found.")

        connection.execute("""
            DELETE FROM customer_addresses
            WHERE id = %s AND customer_id = %s
        """, (address_id, customer_id))

        if existing["is_default"]:
            next_address = connection.execute("""
                SELECT id
                FROM customer_addresses
                WHERE customer_id = %s
                ORDER BY created_at DESC, id DESC
                LIMIT 1
            """, (customer_id,)).fetchone()

            if next_address:
                connection.execute("""
                    UPDATE customer_addresses
                    SET is_default = 1, updated_at = %s
                    WHERE id = %s AND customer_id = %s
                """, (now, next_address["id"], customer_id))

    return {"success": True, "message": "Address deleted successfully."}
