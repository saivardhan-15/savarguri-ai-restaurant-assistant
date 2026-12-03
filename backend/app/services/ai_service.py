
import os
from pathlib import Path

import requests
from dotenv import load_dotenv


# ==========================================
# CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parents[2]

load_dotenv(BASE_DIR / ".env")

AI_PROVIDER = os.getenv("AI_PROVIDER", "groq").lower()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"

GROQ_MODEL = os.getenv(
    "GROQ_MODEL",
    "openai/gpt-oss-120b"
)


# ==========================================
# GROQ PROVIDER
# ==========================================

def _generate_with_groq(messages: list[dict]) -> str:

    if not GROQ_API_KEY:
        raise RuntimeError("GROQ_API_KEY is not configured.")

    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json",
    }

    payload = {
        "model": GROQ_MODEL,
        "messages": messages,
        "max_tokens": 1500,
    }

    try:
        response = requests.post(
            GROQ_API_URL,
            headers=headers,
            json=payload,
            timeout=45,
        )

        response.raise_for_status()

        result = response.json()

        answer = result["choices"][0]["message"]["content"]

        if not answer:
            raise RuntimeError("The AI model returned an empty response.")

        return answer.strip()

    except requests.exceptions.Timeout as error:
        raise RuntimeError("The AI provider request timed out.") from error

    except requests.exceptions.RequestException as error:
        raise RuntimeError(
            f"AI provider request failed: {error}"
        ) from error

    except (KeyError, IndexError, ValueError) as error:
        raise RuntimeError(
            "Unexpected response received from the AI provider."
        ) from error


# ==========================================
# PROVIDER-INDEPENDENT INTERFACE
# ==========================================

def generate_ai_response(messages: list[dict]) -> str:

    if not messages:
        raise ValueError("At least one message is required.")

    if AI_PROVIDER == "groq":
        return _generate_with_groq(messages)

    raise ValueError(
        f"Unsupported AI provider: {AI_PROVIDER}"
    )
