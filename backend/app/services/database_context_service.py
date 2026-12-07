
import re

from app.database import get_connection


STOP_WORDS = {
    "what", "which", "where", "when", "how", "many", "much",
    "the", "is", "are", "do", "does", "can", "you", "your",
    "have", "has", "for", "of", "in", "on", "a", "an", "and",
    "or", "me", "tell", "show", "please", "about", "give",
    "price", "cost", "available", "availability", "menu",
    "dish", "dishes", "food", "item", "items", "category",
    "categories", "list", "all", "there", "any", "with",
    "i", "my", "want", "like", "recommend", "recommendation",
    "popular", "vegetarian", "vegetarians", "nonvegetarian",
    "non", "veg", "cheapest", "cheaper", "cheap", "lowest",
    "low", "expensive", "costliest", "highest", "high",
    "under", "below", "less", "than", "over", "above",
    "more", "maximum", "minimum", "upto", "up", "to",
    "five", "four", "three", "two", "one", "six", "seven",
    "eight", "nine", "ten", "first", "top", "best",
    "inexpensive", "most", "least", "rated", "rating",
    "in", "stock", "rupees", "rs",
    "place", "order", "ordering", "add", "put", "cart",
    "eat", "eating", "hungry", "share", "options",
    "suggest", "suggestions", "meal", "something",
    "yes", "yeah", "sure", "go", "ahead",
    "get", "second", "third", "fourth", "fifth",
    "sixth", "seventh", "eighth", "ninth", "tenth"
}

NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10
}

VEGETARIAN_CATEGORY_NAMES = (
    "Veg Starters",
    "Veg Biryanis & Pulavs",
    "Veg Curries",
    "Breads",
    "South Indian",
    "Desserts",
    "Beverages"
)


def _get_search_tokens(query: str) -> list[str]:
    words = re.findall(r"[a-zA-Z0-9]+", query.lower())

    return [
        word for word in words
        if (
            len(word) >= 2
            and not word.isdigit()
            and word not in STOP_WORDS
        )
    ][:8]

def _get_requested_count(query: str, default: int = 5) -> int:
    query_lower = query.lower()

    # Supports: "five cheapest", "5 cheapest",
    # "five most expensive", and "most expensive 5".
    for word, number in NUMBER_WORDS.items():
        if re.search(
            rf"\b{word}\s+(?:cheapest|most expensive|costliest|"
            rf"least expensive)\b",
            query_lower
        ):
            return number

    number_match = re.search(
        r"\b(\d+)\s+(?:cheapest|most expensive|costliest|"
        r"least expensive)\b",
        query_lower
    )

    if number_match:
        return max(1, min(int(number_match.group(1)), 60))

    for word, number in NUMBER_WORDS.items():
        if re.search(
            rf"\b(?:top|cheapest|most expensive|costliest|first)\s+{word}\b",
            query_lower
        ):
            return number

    number_match = re.search(
        r"\b(?:top|cheapest|most expensive|costliest|first)\s+(\d+)\b",
        query_lower
    )

    if number_match:
        return max(1, min(int(number_match.group(1)), 60))

    return default


def _get_price_limit(query: str):
    """Read price limits even if the currency symbol is missing or corrupted."""

    query_lower = query.lower()

    number_pattern = r"(\d+(?:,\d{3})*(?:\.\d+)?)"
    currency_pattern = r"(?:₹|\?|rs\.?\s*)?"

    # Examples: under 150, below ₹150, less than Rs. 150.
    limit_match = re.search(
        r"\b(?:under|below|less than|up to|upto|at most|"
        r"not more than|maximum)\s*"
        + currency_pattern
        + number_pattern,
        query_lower
    )

    if not limit_match:
        # Also support: ₹150 or Rs. 150.
        limit_match = re.search(
            r"(?:₹|\?|rs\.?\s*)\s*" + number_pattern,
            query_lower
        )

    if not limit_match:
        return None, None

    amount_text = limit_match.group(1)
    amount = float(amount_text.replace(",", ""))

    inclusive = any(
        phrase in query_lower
        for phrase in (
            "up to", "upto", "at most",
            "not more than", "maximum"
        )
    )

    return amount, inclusive


def _get_menu_context(connection, query: str) -> str:
    query_lower = query.lower()
    asks_general_food = bool(re.search(
        r"what can i eat|what should i eat|what to eat|"
        r"hungry|something to eat|food options|meal suggestions",
        query_lower
    ))

    menu_keywords = (
        "menu", "dish", "dishes", "food", "price", "cost",
        "available", "availability", "category", "categories",
        "biryani", "biryanis", "pulav", "pulao",
        "starter", "starters", "curry", "curries",
        "bread", "dessert", "beverage", "paneer",
        "chicken", "mutton", "fish", "prawns",
        "veg", "vegetarian", "non-veg", "nonveg",
        "cheapest", "cheaper", "cheap", "expensive",
        "costliest", "under", "below", "rupees",
        "eat", "eating", "hungry", "meal", "options",
        "suggestions", "craving",
        "recommend", "recommendation", "₹", "rs."
    )

    if not any(keyword in query_lower for keyword in menu_keywords):
        return ""

    sections = []

    total_dishes = connection.execute(
        "SELECT COUNT(*) AS total FROM menu_items"
    ).fetchone()["total"]

    sections.append(
        f"Total dishes in the current database: {total_dishes}"
    )

    conditions = []
    parameters = []

    # Vegetarian / non-vegetarian filters.
    is_non_vegetarian = bool(
        re.search(r"\bnon[- ]?(?:vegetarian|veg)\b", query_lower)
    )

    is_vegetarian = (
        not is_non_vegetarian
        and bool(re.search(r"\b(vegetarian|veg)\b", query_lower))
    )

    if is_vegetarian:
        placeholders = ", ".join(
            "%s" for _ in VEGETARIAN_CATEGORY_NAMES
        )

        conditions.append(
            f"""
            EXISTS (
                SELECT 1
                FROM menu_item_categories mic
                JOIN categories c ON c.id = mic.category_id
                WHERE mic.menu_item_id = m.id
                  AND c.category_name IN ({placeholders})
            )
            """
        )

        parameters.extend(VEGETARIAN_CATEGORY_NAMES)

    elif is_non_vegetarian:
        conditions.append(
            """
            EXISTS (
                SELECT 1
                FROM menu_item_categories mic
                JOIN categories c ON c.id = mic.category_id
                WHERE mic.menu_item_id = m.id
                  AND c.category_name LIKE 'Non-Veg%'
            )
            """
        )

    # Availability.
    asks_unavailable = bool(
        re.search(
            r"\b(unavailable|not available|out of stock)\b",
            query_lower
        )
    )

    asks_available = bool(
        re.search(r"\bavailable\b|\bin stock\b", query_lower)
    )

    if asks_unavailable:
        conditions.append("m.is_available = 0")
    elif asks_available:
        conditions.append("m.is_available = 1")

    # Price limit.
    price_limit, inclusive_price = _get_price_limit(query)

    if price_limit is not None:
        operator = "<=" if inclusive_price else "<"
        conditions.append(f"m.source_price {operator} %s")
        parameters.append(price_limit)

    # Category filters.
    category_patterns = []

    if re.search(r"\bbiryanis?\b|\bpulav\b|\bpulao\b", query_lower):
        category_patterns.extend(["%Biryanis%", "%Pulavs%"])

    if re.search(r"\bstarters?\b", query_lower):
        category_patterns.append("%Starters%")

    if re.search(r"\bcurr(?:y|ies)\b", query_lower):
        category_patterns.append("%Curries%")

    if re.search(r"\bbreads?\b|\broti\b|\bnaan\b", query_lower):
        category_patterns.append("%Breads%")

    if re.search(r"\bdesserts?\b|\bsweets?\b", query_lower):
        category_patterns.append("%Desserts%")

    if re.search(r"\bbeverages?\b|\bdrinks?\b", query_lower):
        category_patterns.append("%Beverages%")

    if re.search(r"\bsouth indian\b|\bdosa\b|\bidli\b", query_lower):
        category_patterns.append("%South Indian%")

    if category_patterns:
        category_conditions = []

        for pattern in category_patterns:
            category_conditions.append(
                """
                EXISTS (
                    SELECT 1
                    FROM menu_item_categories mic
                    JOIN categories c ON c.id = mic.category_id
                    WHERE mic.menu_item_id = m.id
                      AND c.category_name LIKE %s
                )
                """
            )
            parameters.append(pattern)

        conditions.append(
            "(" + " OR ".join(category_conditions) + ")"
        )

    # Dish-name matching.
    tokens = _get_search_tokens(query)

    if tokens:
        # Prefer an exact dish-name match when the question contains
        # the complete name, e.g. "Is Chicken Tikka available?"
        exact_name = " ".join(tokens)

        exact_exists = connection.execute(
            """
            SELECT 1
            FROM menu_items
            WHERE LOWER(TRIM(product_name)) = %s
            LIMIT 1
            """,
            (exact_name,)
        ).fetchone()

        if exact_exists:
            conditions.append(
                "LOWER(TRIM(m.product_name)) = %s"
            )
            parameters.append(exact_name)

        else:
            # Otherwise require every meaningful search word to match
            # the dish name or its category.
            for token in tokens:
                conditions.append(
                    """
                    (
                        LOWER(m.product_name) LIKE %s
                        OR EXISTS (
                            SELECT 1
                            FROM menu_item_categories mic
                            JOIN categories c ON c.id = mic.category_id
                            WHERE mic.menu_item_id = m.id
                              AND LOWER(c.category_name) LIKE %s
                        )
                    )
                    """
                )

                parameters.extend([
                    f"%{token}%",
                    f"%{token}%"
                ])

    # Sorting.
    asks_cheapest = bool(
        re.search(
            r"\b(cheapest|cheaper|least expensive|lowest price|"
            r"low price|inexpensive)\b",
            query_lower
        )
    )

    asks_most_expensive = bool(
        re.search(
            r"\b(most expensive|costliest|highest price|"
            r"highest priced|most costly)\b",
            query_lower
        )
    )

    asks_rating = (
        "rating" in query_lower or "rated" in query_lower
    )

    if asks_cheapest:
        order_clause = "m.source_price ASC, m.product_name ASC"
    elif asks_most_expensive:
        order_clause = "m.source_price DESC, m.product_name ASC"
    elif asks_rating or asks_general_food:
        order_clause = (
            "m.source_rating DESC NULLS LAST, m.product_name ASC"
        )
    else:
        order_clause = "m.product_name ASC"

    if asks_general_food:
        limit = 8
    elif asks_cheapest or asks_most_expensive or asks_rating:
        limit = _get_requested_count(query)
    else:
        limit = 60

    where_clause = (
        "WHERE " + " AND ".join(conditions)
        if conditions
        else ""
    )

    products = connection.execute(
        f"""
        SELECT
            m.id,
            m.product_name,
            m.source_price,
            m.source_rating,
            m.is_available,
            STRING_AGG(DISTINCT c.category_name, ', ') AS categories
        FROM menu_items m
        LEFT JOIN menu_item_categories mic
            ON mic.menu_item_id = m.id
        LEFT JOIN categories c
            ON c.id = mic.category_id
        {where_clause}
        GROUP BY m.id
        ORDER BY {order_clause}
        LIMIT %s
        """,
        parameters + [limit]
    ).fetchall()

    # Category counts.
    if "category" in query_lower or "categories" in query_lower:
        categories = connection.execute(
            """
            SELECT
                c.category_name,
                COUNT(mic.menu_item_id) AS dish_count
            FROM categories c
            LEFT JOIN menu_item_categories mic
                ON mic.category_id = c.id
            GROUP BY c.id, c.category_name
            ORDER BY c.category_name
            """
        ).fetchall()

        sections.append(
            "Menu categories:\n" +
            "\n".join(
                f"- {row['category_name']}: {row['dish_count']} dishes"
                for row in categories
            )
        )

    if products:
        product_lines = []

        for product in products:
            price = (
                f"₹{product['source_price']:,.2f}"
                if product["source_price"] is not None
                else "Price not recorded"
            )

            availability = (
                "Available"
                if product["is_available"]
                else "Currently unavailable"
            )

            rating = (
                f"{product['source_rating']:.1f}/5 "
                "(curated demo rating, not a customer review)"
                if product["source_rating"] is not None
                else "No rating recorded"
            )

            product_lines.append(
                f"- {product['product_name']} | "
                f"Price: {price} | "
                f"Status: {availability} | "
                f"Rating: {rating} | "
                f"Category: {product['categories'] or 'Uncategorized'}"
            )

        if asks_cheapest:
            heading = "Cheapest matching dishes from PostgreSQL:"
        elif asks_most_expensive:
            heading = "Most expensive matching dishes from PostgreSQL:"
        elif price_limit is not None:
            heading = (
                f"Matching dishes within the requested price limit "
                f"of ₹{price_limit:,.2f}:"
            )
        elif is_vegetarian:
            heading = "Matching vegetarian dishes from PostgreSQL:"
        elif is_non_vegetarian:
            heading = "Matching non-vegetarian dishes from PostgreSQL:"
        else:
            heading = "Matching menu items from PostgreSQL:"

        sections.append(
            heading + "\n" + "\n".join(product_lines)
        )

        sections.append(
            "IMPORTANT: Use these PostgreSQL results as the source of truth "
            "for dish names, prices, availability, categories, and ratings. "
            "Do not claim that an unlisted dish matches the customer's filters."
        )

    else:
        sections.append(
            "No menu items matched the requested filters in the current "
            "PostgreSQL database. Clearly tell the customer that no matching "
            "items were found. Do not invent dishes or prices."
        )

    return "\n\n".join(sections)


def _get_customer_order_context(
    connection,
    query: str,
    customer_id: int | None
) -> str:
    """Retrieve only the authenticated customer's own orders."""

    order_keywords = (
        "my order", "my orders", "recent orders",
        "order history", "show orders", "list orders",
        "view orders", "order status", "order number",
        "track my order", "tracking my order",
        "where is my order", "what happened to my order",
        "delivery status", "payment status",
        "refund for my order", "has it arrived",
        "is it delivered", "shipment status",
        "what did i order", "items i ordered",
        "my purchase history"
    )

    if not any(keyword in query.lower() for keyword in order_keywords):
        return ""

    if customer_id is None:
        return (
            "The customer is using guest access. "
            "Private order history is available only after login. "
            "Ask the customer to log in to view their own orders. "
            "Do not search or reveal other customers' orders."
        )

    possible_order_numbers = re.findall(
        r"\b[A-Z0-9][A-Z0-9-]{4,}\b",
        query.upper()
    )

    order = None

    for order_number in possible_order_numbers:
        order = connection.execute(
            """
            SELECT
                id, order_number, subtotal, delivery_fee,
                total_amount, order_status, payment_method,
                payment_status, created_at, updated_at
            FROM orders
            WHERE customer_id = %s
              AND order_number = %s
            """,
            (customer_id, order_number)
        ).fetchone()

        if order:
            break

    if order:
        orders = [order]
    else:
        orders = connection.execute(
            """
            SELECT
                id, order_number, subtotal, delivery_fee,
                total_amount, order_status, payment_method,
                payment_status, created_at, updated_at
            FROM orders
            WHERE customer_id = %s
            ORDER BY created_at DESC, id DESC
            LIMIT 5
            """,
            (customer_id,)
        ).fetchall()

    if not orders:
        return (
            "No orders were found for the currently authenticated "
            "customer. Do not invent order details."
        )

    order_sections = []

    for order in orders:
        items = connection.execute(
            """
            SELECT product_name, unit_price, quantity, line_total
            FROM order_items
            WHERE order_id = %s
            ORDER BY id
            """,
            (order["id"],)
        ).fetchall()

        item_lines = [
            (
                f"- {item['product_name']}: "
                f"{item['quantity']} x ₹{item['unit_price']:.2f} "
                f"= ₹{item['line_total']:.2f}"
            )
            for item in items
        ]

        order_sections.append(
            f"""
Order number: {order['order_number']}
Order status: {order['order_status']}
Payment status: {order['payment_status']}
Payment method: {order['payment_method']}
Subtotal: ₹{order['subtotal']:.2f}
Delivery fee: ₹{order['delivery_fee']:.2f}
Total: ₹{order['total_amount']:.2f}
Created: {order['created_at']}
Items:
{chr(10).join(item_lines) if item_lines else "No item details recorded."}
""".strip()
        )

    return (
        "Orders belonging exclusively to the authenticated customer:\n\n"
        + "\n\n".join(order_sections)
    )

def retrieve_database_context(
    query: str,
    customer_id: int | None = None,
    conversation_history: list[dict] | None = None
) -> str:
    """
    Retrieve database context separately for every question
    in a combined customer message.
    """

    # Use the latest previous user message for short follow-ups.
    menu_query = query
    is_short_follow_up = (
        len(query.split()) <= 8
        and bool(re.search(
            r"\b(yes|yeah|yep|sure|please|share|show|more|"
            r"those|them|it|its|this|that|options|same|first|"
            r"second|third|fourth|fifth|cheaper|similar|another|alternative|"
            r"status|payment|delivery|tracking|go ahead|continue)\b",
            query.lower()
        ))
    )

    if is_short_follow_up and conversation_history:
        for message in conversation_history:
            if message.get("role") == "user":
                previous_query = message.get("content", "").strip()
                if previous_query:
                    menu_query = previous_query + "\n" + query
                break

    connection = get_connection()

    try:
        # Split the current request and relevant follow-up context.
        questions = [
            part.strip()
            for part in re.split(r"\?\s*|\n+", menu_query)
            if part.strip()
        ]

        menu_sections = []

        # Retrieve menu information independently for each question.
        for index, question in enumerate(questions, start=1):
            context = _get_menu_context(connection, question)

            if context:
                menu_sections.append(
                    f"REQUEST {index}: {question}\n{context}"
                )

        # Retrieve customer-specific order information.
        order_context = _get_customer_order_context(
            connection,
            menu_query,
            customer_id
        )

        sections = []

        if menu_sections:
            sections.append(
                "MENU INFORMATION FOR EACH CUSTOMER REQUEST:\n\n"
                + "\n\n".join(menu_sections)
            )

        if order_context:
            sections.append(order_context)

        if not sections:
            return ""

        return "\n\n".join(sections)

    finally:
        connection.close()