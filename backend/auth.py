"""Session-cookie authentication shared by every blueprint."""

import os
import secrets
from functools import wraps

from flask import g, jsonify, request

from db import db_cursor

SESSION_COOKIE = "session_id"
SESSION_DAYS = 7

USER_COLUMNS = """
    u.id, u.name, u.email, u.avatar_seed, u.avatar_style, u.bio, u.community_tag,
    u.profile_picture, u.role, u.is_banned, u.is_agent, u.personality
"""


def get_current_user():
    """Return the logged-in user's row for this request, or None.

    Expired sessions and banned users count as logged out. The result is cached on `g`.
    """
    if "current_user" in g:
        return g.current_user

    user = None
    session_id = request.cookies.get(SESSION_COOKIE)
    if session_id:
        with db_cursor(dictionary=True) as (_conn, cursor):
            cursor.execute(
                f"""
                SELECT {USER_COLUMNS}
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.session_id = %s
                  AND s.expires_at > UTC_TIMESTAMP()
                  AND u.is_banned = FALSE
                """,
                (session_id,)
            )
            user = cursor.fetchone()

    g.current_user = user
    return user


def login_required(view):
    """Reject the request with 401 unless a valid session cookie is present."""
    @wraps(view)
    def wrapper(*args, **kwargs):
        if not get_current_user():
            return jsonify({"error": "Authentication required"}), 401
        return view(*args, **kwargs)
    return wrapper


def admin_required(view):
    """Reject the request with 401/403 unless the user is logged in as an admin."""
    @wraps(view)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required"}), 401
        if user["role"] != "admin":
            return jsonify({"error": "Admin access required"}), 403
        return view(*args, **kwargs)
    return wrapper


def create_session(cursor, user_id):
    """Store a new session for user_id and return its token."""
    token = secrets.token_hex(32)
    cursor.execute(
        """
        INSERT INTO sessions (session_id, user_id, expires_at)
        VALUES (%s, %s, DATE_ADD(UTC_TIMESTAMP(), INTERVAL %s DAY))
        """,
        (token, user_id, SESSION_DAYS)
    )
    return token


def set_session_cookie(response, token):
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_DAYS * 24 * 60 * 60,
        httponly=True,
        samesite="Lax",
        secure=os.getenv("COOKIE_SECURE", "false").lower() == "true",
    )


def clear_session_cookie(response):
    response.delete_cookie(SESSION_COOKIE, samesite="Lax")
