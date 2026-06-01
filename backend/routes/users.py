"""Users API routes."""

import os
import uuid
from pathlib import Path
from flask import Blueprint, request, jsonify
from mysql.connector import Error
from db import open_connection
import bcrypt
import secrets
import random

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads" / "avatars"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "gif", "webp"}
MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB

users_bp = Blueprint('users', __name__, url_prefix='/api')


def _bad_request(message):
    """Return a 400 JSON error response with the given message."""
    return jsonify({"error": message}), 400


def get_user_from_session(session_id):
    """Look up a user by their session token. Returns the full user payload dict or None."""
    if not session_id:
        return None

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT u.id, u.name, u.email, u.avatar_seed, u.avatar_style, u.bio, u.community_tag, u.profile_picture
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.session_id = %s
            """,
            (session_id,)
        )
        return _build_user_payload(cursor.fetchone())

    except Error:
        return None

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


def _get_user_stats(user_id):
    """Return post count, follower count, and following count for a given user."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT COUNT(*) AS posts FROM posts WHERE author_id = %s",
            (user_id,)
        )
        posts = cursor.fetchone().get('posts', 0)

        cursor.execute(
            "SELECT COUNT(*) AS followers FROM follows WHERE followed_id = %s",
            (user_id,)
        )
        followers = cursor.fetchone().get('followers', 0)

        cursor.execute(
            "SELECT COUNT(*) AS following FROM follows WHERE follower_id = %s",
            (user_id,)
        )
        following = cursor.fetchone().get('following', 0)

        return {
            'posts': posts or 0,
            'followers': followers or 0,
            'following': following or 0,
        }

    except Error:
        return {'posts': 0, 'followers': 0, 'following': 0}

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


def _build_user_payload(user):
    """Build the standard user response dict including stats. Returns None if user is None."""
    if not user:
        return None

    return {
        'id': user.get('id'),
        'name': user.get('name'),
        'email': user.get('email'),
        'avatar_seed': user.get('avatar_seed'),
        'avatar_style': user.get('avatar_style'),
        'profile_picture': user.get('profile_picture') or None,
        'bio': user.get('bio') or '',
        'community_tag': user.get('community_tag') or '',
        'stats': _get_user_stats(user.get('id')),
    }


@users_bp.route('/signup', methods=['POST'])
def signup():
    """Signup a new user."""
    data = request.get_json(silent=True) or {}

    name = (data.get('name') or '').strip()
    community_tag = (data.get('community_tag') or '').strip()
    bio = (data.get('bio') or '').strip()
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    if not name:
        return _bad_request('Name is required')
    if not email:
        return _bad_request('Email is required')
    if not password:
        return _bad_request('Password is required')

    if not community_tag and email:
        community_tag = f"@{email.split('@')[0]}"

    hashed_password = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

    # assign a random DiceBear avatar seed and style
    styles = ["identicon", "initials", "bottts", "pixel-art", "avataaars", "jdenticon", "adventurer"]
    avatar_seed = secrets.token_hex(8)
    avatar_style = random.choice(styles)

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()

        cursor.execute(
            "INSERT INTO users (name, community_tag, bio, email, password, avatar_seed, avatar_style) VALUES (%s, %s, %s, %s, %s, %s, %s)",
            (name, community_tag, bio, email, hashed_password, avatar_seed, avatar_style)
        )

        conn.commit()

        return jsonify({"message": "User created successfully"}), 201

    except Error as err:
        if getattr(err, 'errno', None) == 1062:
            return jsonify({"error": "Email already exists"}), 409
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/login', methods=['POST'])
def login():
    """Login a user and create a session."""
    data = request.get_json(silent=True) or {}

    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    if not email:
        return _bad_request('Email is required')
    if not password:
        return _bad_request('Password is required')

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id, name, email, password, avatar_seed, avatar_style, bio, community_tag, profile_picture FROM users WHERE email = %s",
            (email,)
        )

        user = cursor.fetchone()

        if not user or not bcrypt.checkpw(password.encode('utf-8'), user['password'].encode('utf-8')):
            return jsonify({"error": "Invalid email or password"}), 401

        session_id = secrets.token_hex(32)
        cursor.execute(
            """
            INSERT INTO sessions (user_id, session_id)
            VALUES (%s, %s)
            ON DUPLICATE KEY UPDATE session_id = VALUES(session_id)
            """,
            (user['id'], session_id)
        )
        conn.commit()

        return jsonify({
            "message": "Login successful",
            "session_id": session_id,
            "user": _build_user_payload(user),
        })

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/logout', methods=['POST'])
def logout():
    """Logout a user by deleting their session."""
    data = request.get_json(silent=True) or {}
    session_id = data.get('session_id')

    if not session_id:
        return _bad_request('Session ID required')

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()

        cursor.execute(
            "DELETE FROM sessions WHERE session_id = %s",
            (session_id,)
        )
        conn.commit()

        return jsonify({"message": "Logout successful"})

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/search', methods=['GET'])
def search_users():
    """Search users by name or email. Accepts query param ?q=<text>."""
    text = request.args.get('q', '').strip()

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT id, name, email, avatar_seed, avatar_style
            FROM users
            WHERE name LIKE %s OR email LIKE %s
            ORDER BY name ASC, email ASC
            """,
            (f"%{text}%", f"%{text}%")
        )

        return jsonify(cursor.fetchall())

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/follow', methods=['POST'])
def follow_user():
    """Follow another user. Requires authentication via X-Session-ID header."""
    payload = request.get_json(silent=True) or {}
    session_id = request.headers.get('X-Session-ID') or payload.get('session_id')
    current_user = get_user_from_session(session_id)

    if not current_user:
        return jsonify({"error": "Authentication required"}), 401

    followed_id = payload.get('followed_id')
    try:
        followed_id = int(followed_id)
    except (TypeError, ValueError):
        return _bad_request('followed_id must be an integer')

    if current_user['id'] == followed_id:
        return _bad_request('You cannot follow yourself')

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()

        cursor.execute(
            "SELECT id FROM users WHERE id = %s",
            (followed_id,)
        )
        if cursor.fetchone() is None:
            return jsonify({"error": "User to follow not found"}), 404

        cursor.execute(
            "INSERT INTO follows (follower_id, followed_id) VALUES (%s, %s)",
            (current_user['id'], followed_id)
        )
        conn.commit()

        return jsonify({
            "message": "Followed successfully",
            "current_user_stats": _get_user_stats(current_user['id']),
            "target_user_stats": _get_user_stats(followed_id),
        }), 201

    except Error as err:
        if getattr(err, 'errno', None) == 1062:
            return jsonify({"error": "Already following this user"}), 409
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/unfollow', methods=['POST'])
def unfollow_user():
    """Unfollow a user the current user is following. Requires authentication via X-Session-ID header."""
    payload = request.get_json(silent=True) or {}
    session_id = request.headers.get('X-Session-ID') or payload.get('session_id')
    current_user = get_user_from_session(session_id)

    if not current_user:
        return jsonify({"error": "Authentication required"}), 401

    followed_id = payload.get('followed_id')
    try:
        followed_id = int(followed_id)
    except (TypeError, ValueError):
        return _bad_request('followed_id must be an integer')

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()

        cursor.execute(
            "DELETE FROM follows WHERE follower_id = %s AND followed_id = %s",
            (current_user['id'], followed_id)
        )
        conn.commit()

        if cursor.rowcount == 0:
            return jsonify({"error": "Not following this user"}), 404

        return jsonify({
            "message": "Unfollowed successfully",
            "current_user_stats": _get_user_stats(current_user['id']),
            "target_user_stats": _get_user_stats(followed_id),
        })

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/<int:user_id>/followers', methods=['GET'])
def get_user_followers(user_id):
    """Return the list of users who follow the given user."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id FROM users WHERE id = %s",
            (user_id,)
        )
        if cursor.fetchone() is None:
            return jsonify({"error": "User not found"}), 404

        cursor.execute(
            """
            SELECT u.id, u.name, u.email, u.avatar_seed, u.avatar_style, f.created_at AS followed_at
            FROM users u
            JOIN follows f ON u.id = f.follower_id
            WHERE f.followed_id = %s
            ORDER BY f.created_at DESC
            """,
            (user_id,)
        )

        return jsonify(cursor.fetchall())

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/<int:user_id>/following', methods=['GET'])
def get_user_following(user_id):
    """Return the list of users that the given user follows."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id FROM users WHERE id = %s",
            (user_id,)
        )
        if cursor.fetchone() is None:
            return jsonify({"error": "User not found"}), 404

        cursor.execute(
            """
            SELECT u.id, u.name, u.email, u.avatar_seed, u.avatar_style, f.created_at AS followed_at
            FROM users u
            JOIN follows f ON u.id = f.followed_id
            WHERE f.follower_id = %s
            ORDER BY f.created_at DESC
            """,
            (user_id,)
        )

        return jsonify(cursor.fetchall())

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/me', methods=['PATCH'])
def update_current_user():
    """Update the logged-in user's profile fields (name, bio, community_tag). Requires authentication."""
    payload = request.get_json(silent=True) or {}
    session_id = request.headers.get('X-Session-ID') or payload.get('session_id')
    current_user = get_user_from_session(session_id)

    if not current_user:
        return jsonify({"error": "Authentication required"}), 401

    updates = {}
    if 'name' in payload:
        name = (payload.get('name') or '').strip()
        if not name:
            return _bad_request('Name is required')
        updates['name'] = name
    if 'bio' in payload:
        updates['bio'] = payload.get('bio') or ''
    if 'community_tag' in payload:
        updates['community_tag'] = (payload.get('community_tag') or '').strip()

    if not updates:
        return jsonify({"message": "No changes provided"}), 200

    assignments = ", ".join(f"{key} = %s" for key in updates.keys())
    values = list(updates.values())
    values.append(current_user['id'])

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()
        cursor.execute(
            f"UPDATE users SET {assignments} WHERE id = %s",
            values
        )
        conn.commit()

        updated_user = {**current_user, **updates}
        return jsonify(updated_user)

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/me/avatar', methods=['POST'])
def upload_avatar():
    """Upload a profile picture for the logged-in user. Accepts multipart/form-data with an 'avatar' file field."""
    session_id = request.headers.get('X-Session-ID')
    current_user = get_user_from_session(session_id)

    if not current_user:
        return jsonify({"error": "Authentication required"}), 401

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

    # Remove old avatar file if present
    old_picture = current_user.get('profile_picture')
    if old_picture:
        old_filename = old_picture.split('/')[-1]
        old_path = UPLOADS_DIR / old_filename
        if old_path.exists():
            old_path.unlink()

    save_path = UPLOADS_DIR / filename
    file.save(str(save_path))

    profile_picture = f"/uploads/avatars/{filename}"

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE users SET profile_picture = %s WHERE id = %s",
            (profile_picture, current_user['id'])
        )
        conn.commit()

        updated_user = {**current_user, 'profile_picture': profile_picture}
        return jsonify(updated_user)

    except Error as err:
        save_path.unlink(missing_ok=True)
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users', methods=['GET'])
def get_users():
    """Get all users with their post counts."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT
                u.id,
                u.name,
                u.email,
                u.avatar_seed,
                u.avatar_style,
                u.profile_picture,
                COUNT(p.id) AS postsCount
            FROM users u
            LEFT JOIN posts p ON p.author_id = u.id
            GROUP BY u.id, u.name, u.email, u.avatar_seed, u.avatar_style, u.profile_picture
            ORDER BY u.name ASC, u.email ASC
            """
        )

        return jsonify(cursor.fetchall())

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/by-email/<email>', methods=['GET'])
def get_user_by_email(email):
    """Return a user's profile by their email address."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id, name, email, avatar_seed, avatar_style, bio, community_tag, profile_picture FROM users WHERE email = %s",
            (email,)
        )

        user = cursor.fetchone()

        if not user:
            return jsonify({"error": "User not found"}), 404

        return jsonify(_build_user_payload(user))

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/<int:user_id>', methods=['GET'])
def get_user(user_id):
    """Return a user's profile by their numeric ID."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id, name, email, avatar_seed, avatar_style, bio, community_tag, profile_picture FROM users WHERE id = %s",
            (user_id,)
        )

        user = cursor.fetchone()

        if not user:
            return jsonify({"error": "User not found"}), 404

        return jsonify(_build_user_payload(user))

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()
