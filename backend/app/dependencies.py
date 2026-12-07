import hashlib
from typing import Optional

from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.auth import get_current_customer


optional_bearer = HTTPBearer(auto_error=False)


# ==========================================
# OPTIONAL AUTHENTICATION
# ==========================================


def get_optional_current_customer(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(optional_bearer)
):
    if credentials is None:
        return None

    return get_current_customer(credentials)


# ==========================================
# CHAT SESSION SECURITY
# ==========================================

def hash_guest_session_token(token: str) -> str:

    return hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()


def get_chat_owner(
    current_customer,
    guest_session_token
):

    if current_customer is not None:

        return {
            "customer_id": current_customer["id"],
            "guest_session_token_hash": None
        }

    if not guest_session_token:
        raise HTTPException(
            status_code=401,
            detail="A guest session or customer login is required."
        )

    if len(guest_session_token) < 32 or len(guest_session_token) > 200:
        raise HTTPException(
            status_code=401,
            detail="Invalid guest session."
        )

    return {
        "customer_id": None,
        "guest_session_token_hash": hash_guest_session_token(
            guest_session_token
        )
    }


def get_owned_conversation(
    connection,
    conversation_id,
    owner
):

    if owner["customer_id"] is not None:

        conversation = connection.execute(
            """
            SELECT *
            FROM chat_conversations
            WHERE id = %s
            AND customer_id = %s
            AND guest_session_token_hash IS NULL
            """,
            (
                conversation_id,
                owner["customer_id"]
            )
        ).fetchone()

    else:

        conversation = connection.execute(
            """
            SELECT *
            FROM chat_conversations
            WHERE id = %s
            AND customer_id IS NULL
            AND guest_session_token_hash = %s
            """,
            (
                conversation_id,
                owner["guest_session_token_hash"]
            )
        ).fetchone()

    if conversation is None:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found."
        )

    return conversation

