import json
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[2]
MENU_FILE = BASE_DIR / "backend" / "data" / "savarguri_final_menu.json"


def seed_curated_menu(connection):
    """Seed only the 60 curated menu items and their categories."""

    with MENU_FILE.open("r", encoding="utf-8") as file:
        menu = json.load(file)

    if len(menu) != 60:
        raise ValueError(f"Expected 60 menu items, found {len(menu)}")

    external_ids = [item["external_id"] for item in menu]
    category_keys = [item["category_key"] for item in menu]

    if len(set(external_ids)) != 60:
        raise ValueError("Duplicate external_id values found.")

    if len(set(category_keys)) != 10:
        raise ValueError("Expected exactly 10 unique categories.")

    with connection.transaction():
        category_ids = {}

        for item in menu:
            connection.execute(
                """
                INSERT INTO categories (category_key, category_name)
                VALUES (%s, %s)
                ON CONFLICT (category_key)
                DO UPDATE SET category_name = EXCLUDED.category_name
                """,
                (item["category_key"], item["category"])
            )

        for item in menu:
            row = connection.execute(
                """
                SELECT id
                FROM categories
                WHERE category_key = %s
                """,
                (item["category_key"],)
            ).fetchone()

            category_ids[item["category_key"]] = row["id"]

        for item in menu:
            row = connection.execute(
                """
                INSERT INTO menu_items (
                    external_id,
                    provider_name,
                    product_name,
                    source_price,
                    source_rating,
                    source_location,
                    image_url,
                    is_available,
                    rating_conflict
                )
                VALUES (%s, NULL, %s, %s, %s, NULL, %s, 1, %s)
                ON CONFLICT (external_id)
                DO UPDATE SET
                    product_name = EXCLUDED.product_name,
                    source_price = EXCLUDED.source_price,
                    source_rating = EXCLUDED.source_rating,
                    image_url = EXCLUDED.image_url,
                    is_available = 1,
                    rating_conflict = EXCLUDED.rating_conflict
                RETURNING id
                """,
                (
                    item["external_id"],
                    item["product_name"],
                    item["price"],
                    item["source_rating"],
                    item["image_url"],
                    item["rating_conflict"]
                )
            ).fetchone()

            menu_item_id = row["id"]
            category_id = category_ids[item["category_key"]]

            connection.execute(
                """
                DELETE FROM menu_item_categories
                WHERE menu_item_id = %s
                """,
                (menu_item_id,)
            )

            connection.execute(
                """
                INSERT INTO menu_item_categories
                    (menu_item_id, category_id)
                VALUES (%s, %s)
                ON CONFLICT DO NOTHING
                """,
                (menu_item_id, category_id)
            )

    print("Curated menu seeding completed.")
    print("Menu items processed:", len(menu))
    print("Categories processed:", len(category_ids))
