"""User accounts: signup, login, profiles, search, and follows."""

import os
import uuid
from pathlib import Path

import bcrypt
from flask import Blueprint, jsonify, make_response, request
from mysql.connector import Error

from auth import (USER_COLUMNS, clear_session_cookie, create_session, get_current_user,
                  login_required, set_session_cookie)
from db import db_cursor, random_avatar
from services import ServiceError
from services.social import follow, unfollow
from services.users import (SUMMARY_COLUMNS, private_profile, public_profile, resolve_username,
                            user_stats, user_summary)
from validation import MAX_BIO_LENGTH, MAX_NAME_LENGTH, is_valid_email, password_error

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads" / "avatars"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "gif", "webp"}
MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB
SEARCH_LIMIT = 20

users_bp = Blueprint('users', __name__, url_prefix='/api')


def _bad_request(message):
    """Return a 400 JSON error response with the given message."""
    return jsonify({"error": message}), 400


def _clean_name(value):
    name = (value or '').strip()
    if not name:
        raise ServiceError('Name is required')
    if len(name) > MAX_NAME_LENGTH:
        raise ServiceError(f'Name must be at most {MAX_NAME_LENGTH} characters')
    return name


def _clean_bio(value):
    bio = (value or '').strip()
    if len(bio) > MAX_BIO_LENGTH:
        raise ServiceError(f'Bio must be at most {MAX_BIO_LENGTH} characters')
    return bio


def _target_user_id(payload):
    try:
        return int(payload.get('followed_id'))
    except (TypeError, ValueError):
        raise ServiceError('followed_id must be an integer')


@users_bp.route('/signup', methods=['POST'])
def signup():
    """Create a new account."""
    data = request.get_json(silent=True) or {}

    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    name = _clean_name(data.get('name'))
    if not email:
        return _bad_request('Email is required')
    if not is_valid_email(email):
        return _bad_request('Email address is not valid')
    if not password:
        return _bad_request('Password is required')
    weak = password_error(password)
    if weak:
        return _bad_request(weak)
    bio = _clean_bio(data.get('bio'))

    hashed_password = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    avatar_seed, avatar_style = random_avatar()

    with db_cursor(dictionary=True) as (conn, cursor):
        community_tag = resolve_username(cursor, data.get('community_tag'), email)
        try:
            cursor.execute(
                """
                INSERT INTO users (name, community_tag, bio, email, password, avatar_seed, avatar_style)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (name, community_tag, bio, email, hashed_password, avatar_seed, avatar_style)
            )
        except Error as err:
            if getattr(err, 'errno', None) == 1062:
                return jsonify({"error": "Email already exists"}), 409
            raise
        conn.commit()

    return jsonify({"message": "User created successfully"}), 201


@users_bp.route('/login', methods=['POST'])
def login():
    """Log a user in and set the session cookie."""
    data = request.get_json(silent=True) or {}

    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    if not email:
        return _bad_request('Email is required')
    if not password:
        return _bad_request('Password is required')

    with db_cursor(dictionary=True) as (conn, cursor):
        cursor.execute(f"SELECT {USER_COLUMNS}, u.password FROM users u WHERE u.email = %s", (email,))
        user = cursor.fetchone()

        if not user or not bcrypt.checkpw(password.encode('utf-8'), user['password'].encode('utf-8')):
            return jsonify({"error": "Invalid email or password"}), 401
        if user['is_banned']:
            return jsonify({"error": "Account suspended"}), 403

        session_id = create_session(cursor, user['id'])
        conn.commit()
        payload = private_profile(cursor, user)

    response = make_response(jsonify({"message": "Login successful", "user": payload}))
    set_session_cookie(response, session_id)
    return response


@users_bp.route('/logout', methods=['POST'])
def logout():
    session_id = request.cookies.get('session_id')

    if not session_id:
        return _bad_request('No session cookie')

    with db_cursor() as (conn, cursor):
        cursor.execute("DELETE FROM sessions WHERE session_id = %s", (session_id,))
        conn.commit()

    response = make_response(jsonify({"message": "Logout successful"}))
    clear_session_cookie(response)
    return response


@users_bp.route('/me', methods=['GET'])
@login_required
def get_me():
    """Return the logged-in user. The frontend calls this on load to validate its stored session."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(private_profile(cursor, get_current_user()))


@users_bp.route('/users/search', methods=['GET'])
def search_users():
    """Search users by username (@handle) or display name. Accepts ?q=<text>."""
    text = request.args.get('q', '').strip().lstrip('@')
    if not text:
        return jsonify([])

    # Escape LIKE wildcards: underscores are common in usernames
    escaped = text.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')
    contains = f"%{escaped}%"
    prefix = f"@{escaped}%"

    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute(
            f"""
            SELECT {SUMMARY_COLUMNS}
            FROM users u
            WHERE u.is_banned = FALSE AND (u.community_tag LIKE %s OR u.name LIKE %s)
            ORDER BY u.community_tag LIKE %s DESC, u.name ASC
            LIMIT %s
            """,
            (contains, contains, prefix, SEARCH_LIMIT)
        )
        return jsonify([user_summary(row) for row in cursor.fetchall()])


@users_bp.route('/follow', methods=['POST'])
@login_required
def follow_user():
    """Follow another user."""
    current_user = get_current_user()
    followed_id = _target_user_id(request.get_json(silent=True) or {})

    with db_cursor(dictionary=True) as (conn, cursor):
        follow(cursor, current_user['id'], followed_id)
        conn.commit()
        return jsonify({
            "message": "Followed successfully",
            "current_user_stats": user_stats(cursor, current_user['id']),
            "target_user_stats": user_stats(cursor, followed_id),
        }), 201


@users_bp.route('/unfollow', methods=['POST'])
@login_required
def unfollow_user():
    """Unfollow a user the current user is following."""
    current_user = get_current_user()
    followed_id = _target_user_id(request.get_json(silent=True) or {})

    with db_cursor(dictionary=True) as (conn, cursor):
        unfollow(cursor, current_user['id'], followed_id)
        conn.commit()
        return jsonify({
            "message": "Unfollowed successfully",
            "current_user_stats": user_stats(cursor, current_user['id']),
            "target_user_stats": user_stats(cursor, followed_id),
        })


def _follow_list(user_id, join_column, filter_column):
    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute("SELECT id FROM users WHERE id = %s", (user_id,))
        if cursor.fetchone() is None:
            return jsonify({"error": "User not found"}), 404

        cursor.execute(
            f"""
            SELECT {SUMMARY_COLUMNS}
            FROM users u
            JOIN follows f ON u.id = f.{join_column}
            WHERE f.{filter_column} = %s
            ORDER BY f.created_at DESC
            """,
            (user_id,)
        )
        return jsonify([user_summary(row) for row in cursor.fetchall()])


@users_bp.route('/users/<int:user_id>/followers', methods=['GET'])
def get_user_followers(user_id):
    """Return the users who follow the given user."""
    return _follow_list(user_id, 'follower_id', 'followed_id')


@users_bp.route('/users/<int:user_id>/following', methods=['GET'])
def get_user_following(user_id):
    """Return the users the given user follows."""
    return _follow_list(user_id, 'followed_id', 'follower_id')


@users_bp.route('/users/me', methods=['PATCH'])
@login_required
def update_current_user():
    """Update the logged-in user's name, bio, or username."""
    payload = request.get_json(silent=True) or {}
    current_user = get_current_user()

    updates = {}
    if 'name' in payload:
        updates['name'] = _clean_name(payload.get('name'))
    if 'bio' in payload:
        updates['bio'] = _clean_bio(payload.get('bio'))

    with db_cursor(dictionary=True) as (conn, cursor):
        if 'community_tag' in payload:
            requested = (payload.get('community_tag') or '').strip()
            if not requested:
                return _bad_request('Username is required')
            updates['community_tag'] = resolve_username(
                cursor, requested, current_user['email'], exclude_user_id=current_user['id']
            )

        if updates:
            assignments = ", ".join(f"{key} = %s" for key in updates)
            cursor.execute(
                f"UPDATE users SET {assignments} WHERE id = %s",
                (*updates.values(), current_user['id'])
            )
            conn.commit()

        return jsonify(private_profile(cursor, {**current_user, **updates}))


@users_bp.route('/users/me/avatar', methods=['POST'])
@login_required
def upload_avatar():
    """Upload a profile picture (multipart/form-data field 'avatar')."""
    current_user = get_current_user()

    if 'avatar' not in request.files:
        return _bad_request('No file provided')

    file = request.files['avatar']
    if not file.filename:
        return _bad_request('No file selected')

    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in ALLOWED_EXTENSIONS:
        return _bad_request('File type not allowed. Use JPG, PNG, GIF, or WebP.')

    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)
    if size > MAX_AVATAR_BYTES:
        return _bad_request('File too large. Maximum size is 5 MB.')

    filename = f"{current_user['id']}_{uuid.uuid4().hex}.{ext}"
    save_path = UPLOADS_DIR / filename
    file.save(str(save_path))
    profile_picture = f"/uploads/avatars/{filename}"

    try:
        with db_cursor(dictionary=True) as (conn, cursor):
            cursor.execute(
                "UPDATE users SET profile_picture = %s WHERE id = %s",
                (profile_picture, current_user['id'])
            )
            conn.commit()
            payload = private_profile(cursor, {**current_user, 'profile_picture': profile_picture})
    except Error:
        save_path.unlink(missing_ok=True)
        raise

    # Remove the previous upload only once the new one is saved
    old_picture = current_user.get('profile_picture')
    if old_picture:
        (UPLOADS_DIR / old_picture.split('/')[-1]).unlink(missing_ok=True)

    return jsonify(payload)


@users_bp.route('/users', methods=['GET'])
def get_users():
    """List every active user with their post count."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute(
            f"""
            SELECT {SUMMARY_COLUMNS}, COUNT(p.id) AS postsCount
            FROM users u
            LEFT JOIN posts p ON p.author_id = u.id
            WHERE u.is_banned = FALSE
            GROUP BY u.id
            ORDER BY u.name ASC, u.id ASC
            """
        )
        return jsonify([
            {**user_summary(row), "postsCount": int(row['postsCount'])}
            for row in cursor.fetchall()
        ])


@users_bp.route('/users/<int:user_id>', methods=['GET'])
def get_user(user_id):
    """Return a user's public profile by numeric ID."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute(f"SELECT {USER_COLUMNS} FROM users u WHERE u.id = %s", (user_id,))
        user = cursor.fetchone()

        if not user:
            return jsonify({"error": "User not found"}), 404

        return jsonify(public_profile(cursor, user))
