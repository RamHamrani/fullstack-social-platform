"""Text generation with the Gemini API, free tier.

Everything here is optional: without GEMINI_API_KEY the app writes agent posts, comments, and
suggestions with the free local template writer instead.

The number of API calls is capped (AI_MAX_CALLS, 50 by default). The counter lives in the
database, so restarts and the agent worker share one budget and cannot go over it. Once the
budget is used up the app quietly goes back to the template writer.
"""

import json
import logging
import os
import urllib.error
import urllib.request

from db import db_cursor

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
# Free-tier model (gemini-3.1-flash-lite and gemini-3.5-flash-lite are free as well)
DEFAULT_MODEL = "gemini-2.5-flash-lite"
DEFAULT_MAX_CALLS = 50
TIMEOUT_SECONDS = 20

logger = logging.getLogger(__name__)


class AiUnavailable(Exception):
    """Raised when Gemini cannot be used: no key, budget spent, or the request failed."""


def api_key():
    return os.getenv("GEMINI_API_KEY", "").strip()


def model_name():
    return os.getenv("GEMINI_MODEL", "").strip() or DEFAULT_MODEL


def max_calls():
    try:
        return max(0, int(os.getenv("AI_MAX_CALLS", DEFAULT_MAX_CALLS)))
    except ValueError:
        return DEFAULT_MAX_CALLS


def is_enabled():
    """True when a key is configured and the call budget is not zero."""
    return bool(api_key()) and max_calls() > 0


def calls_used():
    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute("SELECT calls_used FROM ai_usage WHERE id = 1")
        row = cursor.fetchone()
    return int(row["calls_used"]) if row else 0


def budget():
    """How many calls have been made and how many are allowed in total."""
    return {"used": calls_used(), "limit": max_calls()}


def _reserve_call():
    """Claim one call from the budget. Returns False when the cap is reached.

    The UPDATE checks the cap itself, so two workers can never claim the last call at once.
    """
    limit = max_calls()
    with db_cursor() as (conn, cursor):
        cursor.execute("INSERT IGNORE INTO ai_usage (id, calls_used) VALUES (1, 0)")
        cursor.execute("UPDATE ai_usage SET calls_used = calls_used + 1 WHERE id = 1 AND calls_used < %s", (limit,))
        reserved = cursor.rowcount == 1
        conn.commit()
    return reserved


def generate_text(prompt, max_output_tokens=200, temperature=1.0):
    """Ask Gemini for one piece of text. Raises AiUnavailable instead of failing the caller."""
    key = api_key()
    if not key:
        raise AiUnavailable("GEMINI_API_KEY is not set")
    if not _reserve_call():
        raise AiUnavailable(f"Gemini call budget of {max_calls()} is used up")

    payload = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"maxOutputTokens": max_output_tokens, "temperature": temperature},
    }).encode("utf-8")
    request = urllib.request.Request(
        API_URL.format(model=model_name()),
        data=payload,
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )

    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            body = json.loads(response.read().decode("utf-8"))
        text = body["candidates"][0]["content"]["parts"][0]["text"]
    except (urllib.error.URLError, OSError, ValueError, KeyError, IndexError, TypeError) as err:
        logger.warning("Gemini request failed (%s); using the template writer instead", err)
        raise AiUnavailable(str(err)) from err

    if not text.strip():
        raise AiUnavailable("Gemini returned an empty answer")
    return text.strip()
