
import sqlite3
from pathlib import Path


# ==========================================
# DATABASE CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parents[2]

DATABASE_DIR = BASE_DIR / "database"
DATABASE_PATH = DATABASE_DIR / "savarguri.db"


# ==========================================
# DATABASE CONNECTION
# ==========================================

def get_connection():

    DATABASE_DIR.mkdir(parents=True, exist_ok=True)

    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row

    connection.execute("PRAGMA foreign_keys = ON")

    return connection


# ==========================================
# TABLE CREATION
# ==========================================

def create_tables():

    connection = get_connection()
    cursor = connection.cursor()

    try:

        # ----------------------------------
        # 1. API SOURCE RECORDS
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS api_source_records (

                id INTEGER PRIMARY KEY AUTOINCREMENT,
                external_id TEXT NOT NULL,
                source_collection TEXT NOT NULL,
                provider_name TEXT,
                product_name TEXT,
                source_price REAL,
                source_rating REAL,
                source_location TEXT,
                image_url TEXT,
                raw_json TEXT NOT NULL,
                imported_at TEXT NOT NULL

            )
        """)

        source_columns = {
            row["name"]
            for row in cursor.execute(
                "PRAGMA table_info(api_source_records)"
            ).fetchall()
        }

        if "source_collection" not in source_columns:

            cursor.execute("""
                ALTER TABLE api_source_records
                ADD COLUMN source_collection TEXT
            """)

        # ----------------------------------
        # 2. MENU PRODUCTS
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS menu_items (

                id INTEGER PRIMARY KEY AUTOINCREMENT,
                external_id TEXT NOT NULL UNIQUE,
                provider_name TEXT,
                product_name TEXT,
                source_price REAL,
                source_rating REAL,
                rating_conflict INTEGER NOT NULL DEFAULT 0,
                source_location TEXT,
                image_url TEXT,
                is_available INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL

            )
        """)

        menu_columns = {
            row["name"]
            for row in cursor.execute(
                "PRAGMA table_info(menu_items)"
            ).fetchall()
        }

        if "rating_conflict" not in menu_columns:

            cursor.execute("""
                ALTER TABLE menu_items
                ADD COLUMN rating_conflict INTEGER NOT NULL DEFAULT 0
            """)

        # ----------------------------------
        # 3. CATEGORIES
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS categories (

                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category_key TEXT NOT NULL UNIQUE,
                category_name TEXT NOT NULL

            )
        """)

        # ----------------------------------
        # 4. MENU ITEM CATEGORIES
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS menu_item_categories (

                menu_item_id INTEGER NOT NULL,
                category_id INTEGER NOT NULL,

                PRIMARY KEY (menu_item_id, category_id),

                FOREIGN KEY (menu_item_id)
                    REFERENCES menu_items(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (category_id)
                    REFERENCES categories(id)
                    ON DELETE CASCADE

            )
        """)

        # ----------------------------------
        # 5. CUSTOMERS
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS customers (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                full_name TEXT NOT NULL,

                email TEXT NOT NULL COLLATE NOCASE UNIQUE,

                password_hash TEXT NOT NULL,

                phone TEXT,

                role TEXT NOT NULL DEFAULT 'customer'
                    CHECK (role IN ('customer', 'admin')),

                is_active INTEGER NOT NULL DEFAULT 1,

                created_at TEXT NOT NULL,

                updated_at TEXT NOT NULL

            )
        """)

        # ----------------------------------
        # 6. CUSTOMER ORDERS
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS orders (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                order_number TEXT NOT NULL UNIQUE,

                customer_name TEXT NOT NULL,

                customer_email TEXT NOT NULL,

                customer_phone TEXT NOT NULL,

                address_line TEXT NOT NULL,

                city TEXT NOT NULL,

                state TEXT NOT NULL,

                postal_code TEXT NOT NULL,

                delivery_notes TEXT,

                subtotal REAL NOT NULL CHECK (subtotal >= 0),

                delivery_fee REAL NOT NULL DEFAULT 0
                    CHECK (delivery_fee >= 0),

                total_amount REAL NOT NULL CHECK (total_amount >= 0),

                order_status TEXT NOT NULL DEFAULT 'placed',

                payment_method TEXT NOT NULL DEFAULT 'simulated',

                payment_status TEXT NOT NULL DEFAULT 'simulated',

                customer_id INTEGER,

                created_at TEXT NOT NULL,

                updated_at TEXT NOT NULL,

                FOREIGN KEY (customer_id)
                    REFERENCES customers(id)
                    ON DELETE SET NULL

            )
        """)

        # ----------------------------------
        # 7. MIGRATE EXISTING ORDERS
        # ----------------------------------

        order_columns = {
            row["name"]
            for row in cursor.execute(
                "PRAGMA table_info(orders)"
            ).fetchall()
        }

        if "customer_id" not in order_columns:

            cursor.execute("""
                ALTER TABLE orders
                ADD COLUMN customer_id INTEGER
                REFERENCES customers(id)
                ON DELETE SET NULL
            """)

        # ----------------------------------
        # 8. ORDER ITEMS
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS order_items (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                order_id INTEGER NOT NULL,

                menu_item_id INTEGER,

                external_id TEXT NOT NULL,

                product_name TEXT NOT NULL,

                provider_name TEXT,

                image_url TEXT,

                unit_price REAL NOT NULL CHECK (unit_price >= 0),

                quantity INTEGER NOT NULL CHECK (quantity > 0),

                line_total REAL NOT NULL CHECK (line_total >= 0),

                FOREIGN KEY (order_id)
                    REFERENCES orders(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (menu_item_id)
                    REFERENCES menu_items(id)
                    ON DELETE SET NULL

            )
        """)

        # ----------------------------------
        # 9. CHAT CONVERSATIONS
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_conversations (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                customer_id INTEGER,

                guest_session_token_hash TEXT,

                title TEXT NOT NULL DEFAULT 'New Conversation',

                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

                CHECK (
                    (
                        customer_id IS NOT NULL
                        AND guest_session_token_hash IS NULL
                    )
                    OR
                    (
                        customer_id IS NULL
                        AND guest_session_token_hash IS NOT NULL
                        AND length(guest_session_token_hash) = 64
                    )
                ),

                FOREIGN KEY (customer_id)
                    REFERENCES customers(id)
                    ON DELETE CASCADE

            )
        """)

        # ----------------------------------
        # 10. CHAT MESSAGES
        # ----------------------------------

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                conversation_id INTEGER NOT NULL,

                role TEXT NOT NULL
                    CHECK (role IN ('user', 'assistant')),

                content TEXT NOT NULL
                    CHECK (length(trim(content)) > 0),

                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (conversation_id)
                    REFERENCES chat_conversations(id)
                    ON DELETE CASCADE

            )
        """)

        # ----------------------------------
        # 11. INDEXES
        # ----------------------------------

        indexes = [

            """
            CREATE INDEX IF NOT EXISTS idx_source_external_id
            ON api_source_records(external_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_source_collection
            ON api_source_records(source_collection)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_menu_product_name
            ON menu_items(product_name)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_category_key
            ON categories(category_key)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_orders_order_number
            ON orders(order_number)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_orders_created_at
            ON orders(created_at)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_order_items_order_id
            ON order_items(order_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_customers_email
            ON customers(email)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_orders_customer_id
            ON orders(customer_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_chat_customer_id
            ON chat_conversations(customer_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_chat_guest_session_hash
            ON chat_conversations(guest_session_token_hash)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_chat_conversation_updated
            ON chat_conversations(updated_at)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation
            ON chat_messages(conversation_id, created_at)
            """

        ]

        for index_sql in indexes:
            cursor.execute(index_sql)

        connection.commit()

        print("SAVARGURI database initialized successfully!")
        print(f"Database location: {DATABASE_PATH}")

    except Exception:

        connection.rollback()
        raise

    finally:

        connection.close()


# ==========================================
# DATABASE VERIFICATION
# ==========================================

def verify_tables():

    connection = get_connection()

    try:

        tables = connection.execute("""
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        """).fetchall()

        print("\n========== DATABASE TABLES ==========")

        for table in tables:
            print("-", table["name"])

        print("=====================================")

        print("\n========== CUSTOMER COLUMNS ==========")

        columns = connection.execute(
            "PRAGMA table_info(customers)"
        ).fetchall()

        for column in columns:
            print("-", column["name"])

        print("======================================")

        print("\n========== ORDER COLUMNS ==========")

        columns = connection.execute(
            "PRAGMA table_info(orders)"
        ).fetchall()

        for column in columns:
            print("-", column["name"])

        print("===================================")

        print("\n========== CHAT CONVERSATION COLUMNS ==========")

        columns = connection.execute(
            "PRAGMA table_info(chat_conversations)"
        ).fetchall()

        for column in columns:
            print("-", column["name"])

        print("===============================================")

        print("\n========== CHAT MESSAGE COLUMNS ==========")

        columns = connection.execute(
            "PRAGMA table_info(chat_messages)"
        ).fetchall()

        for column in columns:
            print("-", column["name"])

        print("==========================================")

    finally:

        connection.close()


# ==========================================
# RUN DIRECTLY
# ==========================================

if __name__ == "__main__":

    create_tables()
    verify_tables()
