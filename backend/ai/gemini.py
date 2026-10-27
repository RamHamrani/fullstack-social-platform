"""Text generation with the Gemini API, free tier.

Everything here is optional: without GEMINI_API_KEY the app writes agent posts, comments, and
suggestions with the free local template writer instead.

The number of API calls per day is capped (AI_MAX_CALLS, 50 by default). The day follows
Google's quota day, which resets at midnight Pacific time, so the app starts using Gemini again
when the free tier does. The counter lives in the database, so restarts and the agent worker
share one budget and cannot go over it. Once today's budget is used up the app quietly goes
back to the template writer until the next day.
"""

import json
import logging
import os
import urllib.error
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from db import db_cursor

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
# Free-tier model (gemini-3.1-flash-lite is free as well)
DEFAULT_MODEL = "gemini-3.5-flash-lite"
DEFAULT_MAX_CALLS = 50
TIMEOUT_SECONDS = 20
# Google resets the free tier's requests-per-day quota at midnight Pacific time
QUOTA_TIMEZONE = ZoneInfo("America/Los_Angeles")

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


def quota_day(now=None):
    """The date of Google's quota day: today in Pacific time."""
    return (now or datetime.now(timezone.utc)).astimezone(QUOTA_TIMEZONE).date()


def calls_used():
    """Calls made so far on the current quota day."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute("SELECT calls_used, usage_date FROM ai_usage WHERE id = 1")
        row = cursor.fetchone()
    if not row or row["usage_date"] != quota_day():
        return 0
    return int(row["calls_used"])


def budget():
    """How many calls have been made today and how many are allowed per day."""
    return {"used": calls_used(), "limit": max_calls()}


def _reserve_call():
    """Claim one call from today's budget. Returns False when the cap is reached.

    The UPDATE checks the cap itself, so two workers can never claim the last call at once.
    A stored date other than today means a new quota day, so the count starts again at 1.
    """
    limit = max_calls()
    if limit == 0:
        return False
    today = quota_day()
    with db_cursor() as (conn, cursor):
        cursor.execute("INSERT IGNORE INTO ai_usage (id, calls_used) VALUES (1, 0)")
        # MySQL applies SET left to right, so calls_used is computed from the old usage_date
        cursor.execute(
            """
            UPDATE ai_usage
            SET calls_used = IF(usage_date <=> %s, calls_used + 1, 1), usage_date = %s
            WHERE id = 1 AND (NOT usage_date <=> %s OR calls_used < %s)
            """,
            (today, today, today, limit),
        )
        reserved = cursor.rowcount == 1
        conn.commit()
    return reserved


def generate_text(prompt, max_output_tokens=200, temperature=1.0):
    """Ask Gemini for one piece of text. Raises AiUnavailable instead of failing the caller."""
    key = api_key()
    if not key:
        raise AiUnavailable("GEMINI_API_KEY is not set")
    if not _reserve_call():
        raise AiUnavailable(f"Gemini call budget of {max_calls()} for today is used up")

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
