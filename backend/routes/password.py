"""Password reset by email: request a single-use link, then set a new password with it."""

import hashlib
import logging
import os
import secrets
import smtplib

import bcrypt
from flask import Blueprint, jsonify, request

from db import db_cursor
from mailer import send_email
from validation import password_error

RESET_LINK_MINUTES = 30
RESEND_COOLDOWN_SECONDS = 60
GENERIC_REPLY = "If an account exists for that email, we sent a link to reset the password."

logger = logging.getLogger(__name__)

password_bp = Blueprint('password', __name__, url_prefix='/api/password')


def _hash_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _reset_email(name, link):
    return (
        f"Hi {name},\n\n"
        "Someone asked to reset the password for your Sportzy account.\n"
        f"If it was you, open this link within {RESET_LINK_MINUTES} minutes to choose a new password:\n\n"
        f"{link}\n\n"
        "The link works once. If you did not ask for this, ignore this email and your password stays the same.\n"
    )


@password_bp.route('/forgot', methods=['POST'])
def forgot_password():
    """Email a reset link. The reply is the same whether or not the account exists."""
    email = ((request.get_json(silent=True) or {}).get('email') or '').strip().lower()

    with db_cursor(dictionary=True) as (conn, cursor):
        cursor.execute(
            """
            SELECT u.id, u.name, u.email,
                   (SELECT COUNT(*) FROM password_resets pr
                     WHERE pr.user_id = u.id
                       AND pr.created_at > UTC_TIMESTAMP() - INTERVAL %s SECOND) AS recent_requests
            FROM users u
            WHERE u.email = %s AND u.is_banned = FALSE AND u.is_agent = FALSE
            """,
            (RESEND_COOLDOWN_SECONDS, email)
        )
        user = cursor.fetchone()
        if not user or user['recent_requests']:
            return jsonify({"message": GENERIC_REPLY})

        # Only a hash is stored, so a leaked database cannot be used to reset passwords
        token = secrets.token_urlsafe(32)
        cursor.execute(
            """
            INSERT INTO password_resets (user_id, token_hash, expires_at)
            VALUES (%s, %s, UTC_TIMESTAMP() + INTERVAL %s MINUTE)
            """,
            (user['id'], _hash_token(token), RESET_LINK_MINUTES)
        )
        conn.commit()

    base_url = os.getenv("APP_BASE_URL", "http://localhost:5173").rstrip('/')
    link = f"{base_url}/reset-password?token={token}"
    try:
        send_email(user['email'], "Reset your Sportzy password", _reset_email(user['name'], link))
    except (smtplib.SMTPException, OSError):
        logger.exception("Could not send the password reset email")
        return jsonify({"error": "We could not send the email right now. Please try again later."}), 503

    return jsonify({"message": GENERIC_REPLY})


@password_bp.route('/reset', methods=['POST'])
def reset_password():
    """Set a new password with a valid reset token. Signs the user out everywhere."""
    payload = request.get_json(silent=True) or {}
    token = (payload.get('token') or '').strip()
    password = payload.get('password') or ''

    weak = password_error(password)
    if weak:
        return jsonify({"error": weak}), 400

    with db_cursor(dictionary=True) as (conn, cursor):
        cursor.execute(
            """
            SELECT pr.user_id
            FROM password_resets pr
            JOIN users u ON u.id = pr.user_id
            WHERE pr.token_hash = %s
              AND pr.used_at IS NULL
              AND pr.expires_at > UTC_TIMESTAMP()
              AND u.is_banned = FALSE
            """,
            (_hash_token(token),)
        )
        reset = cursor.fetchone()
        if not token or not reset:
            return jsonify({"error": "This reset link is invalid or has expired. Please request a new one."}), 400

        user_id = reset['user_id']
        hashed = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        cursor.execute("UPDATE users SET password = %s WHERE id = %s", (hashed, user_id))
        # Burn this link and any other outstanding ones, and end every existing session
        cursor.execute(
            "UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE user_id = %s AND used_at IS NULL",
            (user_id,)
        )
        cursor.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))
        conn.commit()

    return jsonify({"message": "Your password was changed. Please log in with the new password."})
