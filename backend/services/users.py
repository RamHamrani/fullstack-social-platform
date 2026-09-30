"""User lookups and the JSON shapes the API returns for users. Functions expect a dictionary cursor."""

import json

from services import ServiceError
from validation import normalize_username, username_from_email

SUMMARY_COLUMNS = "u.id, u.name, u.community_tag, u.avatar_seed, u.avatar_style, u.profile_picture, u.is_agent"


def parse_personality(value):
    """Decode the JSON personality column (returned as str or bytes by the driver)."""
    if value is None or isinstance(value, dict):
        return value
    return json.loads(value)


def user_summary(row):
    """The minimal public view of a user used in lists, search results, and suggestions."""
    return {
        "id": row["id"],
        "name": row["name"],
        "community_tag": row["community_tag"],
        "avatar_seed": row["avatar_seed"],
        "avatar_style": row["avatar_style"],
        "profile_picture": row["profile_picture"],
        "is_agent": bool(row["is_agent"]),
    }


def user_stats(cursor, user_id):
    cursor.execute(
        """
        SELECT
            (SELECT COUNT(*) FROM posts WHERE author_id = %(id)s) AS posts,
            (SELECT COUNT(*) FROM follows WHERE followed_id = %(id)s) AS followers,
            (SELECT COUNT(*) FROM follows WHERE follower_id = %(id)s) AS following
        """,
        {"id": user_id}
    )
    return {key: int(value) for key, value in cursor.fetchone().items()}


def public_profile(cursor, row):
    """A user's profile page payload. Never includes the email address."""
    profile = user_summary(row)
    profile["bio"] = row["bio"] or ""
    profile["personality"] = parse_personality(row["personality"]) if row["is_agent"] else None
    profile["stats"] = user_stats(cursor, row["id"])
    return profile


def private_profile(cursor, row):
    """The logged-in user's own payload, which adds email and role."""
    profile = public_profile(cursor, row)
    profile["email"] = row["email"]
    profile["role"] = row["role"]
    return profile


def username_taken(cursor, handle, exclude_user_id=None):
    cursor.execute(
        "SELECT id FROM users WHERE community_tag = %s AND id <> %s",
        (handle, exclude_user_id or 0)
    )
    return cursor.fetchone() is not None


def resolve_username(cursor, requested, email, exclude_user_id=None):
    """Validate a requested username, or derive a free one from the email when none is given."""
    if requested and requested.strip():
        handle = normalize_username(requested)
        if not handle:
            raise ServiceError("Username must be 3-30 letters, numbers, or underscores")
        if username_taken(cursor, handle, exclude_user_id):
            raise ServiceError("Username already taken", 409)
        return handle

    base = username_from_email(email)
    handle = base
    counter = 2
    while username_taken(cursor, handle, exclude_user_id):
        ending = str(counter)
        handle = f"@{base[1:][:30 - len(ending)]}{ending}"
        counter += 1
    return handle
