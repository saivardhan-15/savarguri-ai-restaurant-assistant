from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.database import get_connection

router = APIRouter()


# ==========================================
# GET ALL CATEGORIES
# ==========================================

@router.get("/api/categories")
def get_categories():

    connection = get_connection()

    try:
        categories = connection.execute("""
            SELECT
                c.id,
                c.category_key,
                c.category_name,
                COUNT(mic.menu_item_id) AS product_count
            FROM categories c
            LEFT JOIN menu_item_categories mic
                ON c.id = mic.category_id
            GROUP BY c.id
            ORDER BY c.category_name
        """).fetchall()

        return {
            "total": len(categories),
            "categories": [
                dict(category) for category in categories
            ]
        }

    finally:
        connection.close()


# ==========================================
# GET PRODUCTS
# SEARCH, FILTER, SORT AND PAGINATION
# ==========================================

@router.get("/api/products")
def get_products(
    category: Optional[str] = None,
    search: Optional[str] = None,
    sort_by: str = Query(
        default="name",
        pattern="^(name|price|rating)$"
    ),
    order: str = Query(
        default="asc",
        pattern="^(asc|desc)$"
    ),
    limit: int = Query(
        default=20,
        ge=1,
        le=100
    ),
    offset: int = Query(
        default=0,
        ge=0
    )
):

    connection = get_connection()

    try:
        conditions = []
        parameters = []

        if category:
            conditions.append("""
                EXISTS (
                    SELECT 1
                    FROM menu_item_categories mic
                    JOIN categories c
                        ON c.id = mic.category_id
                    WHERE mic.menu_item_id = menu_items.id
                    AND c.category_key = %s
                )
            """)

            parameters.append(category)

        if search:
            conditions.append("""
                (
                    product_name LIKE %s
                    OR provider_name LIKE %s
                )
            """)

            search_value = f"%{search}%"

            parameters.extend([
                search_value,
                search_value
            ])

        where_clause = ""

        if conditions:
            where_clause = "WHERE " + " AND ".join(conditions)

        total = connection.execute(
            f"""
            SELECT COUNT(*) AS total
            FROM menu_items
            {where_clause}
            """,
            parameters
        ).fetchone()["total"]

        sort_columns = {
            "name": "product_name",
            "price": "source_price",
            "rating": "source_rating"
        }

        sort_column = sort_columns[sort_by]
        sort_direction = order.upper()

        products = connection.execute(
            f"""
            SELECT
                menu_items.id,
                menu_items.external_id,
                menu_items.provider_name,
                menu_items.product_name,
                menu_items.source_price,
                menu_items.source_rating,
                menu_items.rating_conflict,
                menu_items.source_location,
                menu_items.image_url,
                menu_items.is_available
            FROM menu_items
            {where_clause}
            ORDER BY
                {sort_column} {sort_direction} NULLS LAST,
                product_name ASC
            LIMIT %s OFFSET %s
            """,
            parameters + [limit, offset]
        ).fetchall()

        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "count": len(products),
            "products": [
                dict(product) for product in products
            ]
        }

    finally:
        connection.close()


# ==========================================
# GET SINGLE PRODUCT
# ==========================================

@router.get("/api/products/{external_id}")
def get_product(external_id: str):

    connection = get_connection()

    try:
        product = connection.execute("""
            SELECT
                id,
                external_id,
                provider_name,
                product_name,
                source_price,
                source_rating,
                rating_conflict,
                source_location,
                image_url,
                is_available
            FROM menu_items
            WHERE external_id = %s
        """, (external_id,)).fetchone()

        if not product:
            raise HTTPException(
                status_code=404,
                detail="Product not found"
            )

        categories = connection.execute("""
            SELECT
                c.category_key,
                c.category_name
            FROM categories c
            JOIN menu_item_categories mic
                ON c.id = mic.category_id
            WHERE mic.menu_item_id = %s
            ORDER BY c.category_name
        """, (product["id"],)).fetchall()

        result = dict(product)

        result["categories"] = [
            dict(category) for category in categories
        ]

        return result

    finally:
        connection.close()


# ==========================================