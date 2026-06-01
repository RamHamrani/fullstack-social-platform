"""Posts API routes."""

import datetime
import uuid
from pathlib import Path
from flask import Blueprint, request, jsonify
from mysql.connector import Error
from db import open_connection

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads" / "posts"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "gif", "webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

posts_bp = Blueprint('posts', __name__, url_prefix='/api')


def get_user_from_session(session_id):
    """Look up a user by their session token. Returns the user dict or None if not found."""
    if not session_id:
        return None

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT u.id, u.name, u.email
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.session_id = %s
            """,
            (session_id,)
        )
        return cursor.fetchone()

    except Error:
        return None

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@posts_bp.route('/posts', methods=['GET', 'POST'])
def posts():
    """
    GET: Return all posts from global feed.
    POST: Create a new post.
    """
    if request.method == 'POST':
        return create_post()
    else:
        return get_all_posts()


def get_all_posts():
    """Return all posts from all users ordered by newest first, with pagination via offset/limit."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        offset = request.args.get('offset', default=0, type=int) or 0
        limit = request.args.get('limit', default=20, type=int) or 20
        if offset < 0:
            offset = 0
        if limit <= 0 or limit > 100:
            limit = 20

        query = """
            SELECT
                p.id,
                p.title,
                p.body,
                p.author_id,
                u.name AS author_name,
                u.email AS author_email,
                u.avatar_seed,
                u.avatar_style,
                u.profile_picture,
                p.image_url,
                p.created_at
            FROM posts p
            JOIN users u ON p.author_id = u.id
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT %s OFFSET %s
        """

        cursor.execute(query, (limit, offset))
        posts = cursor.fetchall()
        # Convert datetime objects to ISO strings so they can be JSON serialized
        for post in posts:
            if isinstance(post.get('created_at'), datetime.datetime):
                post['created_at'] = post['created_at'].isoformat()
        return jsonify(posts)

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


def create_post():
    """
    Create a new post for the authenticated user.
    Accepts multipart/form-data with fields: title, body, and an optional image file.
    """
    session_id = request.headers.get('X-Session-ID') or request.form.get('session_id')
    user = get_user_from_session(session_id)

    if not user:
        return jsonify({"error": "Authentication required"}), 401

    title = (request.form.get('title') or '').strip()
    body = (request.form.get('body') or '').strip()

    if not title:
        return jsonify({"error": "Title is required"}), 400
    if not body:
        return jsonify({"error": "Body is required"}), 400

    # Handle optional image upload — validate type and size before saving to disk
    image_url = None
    file = request.files.get('image')
    if file and file.filename:
        ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
        if ext not in ALLOWED_EXTENSIONS:
            return jsonify({"error": "File type not allowed. Use JPG, PNG, GIF, or WebP."}), 400

        file.seek(0, 2)  # seek to end to measure file size without reading the whole file
        size = file.tell()
        file.seek(0)
        if size > MAX_IMAGE_BYTES:
            return jsonify({"error": "Image too large. Maximum size is 5 MB."}), 400

        # Use a UUID filename to avoid collisions and not expose the original filename
        filename = f"{uuid.uuid4().hex}.{ext}"
        file.save(str(UPLOADS_DIR / filename))
        image_url = f"/uploads/posts/{filename}"

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()

        cursor.execute(
            """
            INSERT INTO posts (title, body, author_id, image_url)
            VALUES (%s, %s, %s, %s)
            """,
            (title, body, user['id'], image_url)
        )

        conn.commit()
        post_id = cursor.lastrowid

        # Fetch the server-generated timestamp so the response matches what's in the DB
        cursor.execute(
            "SELECT created_at FROM posts WHERE id = %s",
            (post_id,)
        )
        created_at = cursor.fetchone()[0]
        if isinstance(created_at, datetime.datetime):
            created_at = created_at.isoformat()

        return jsonify({
            "id": post_id,
            "title": title,
            "body": body,
            "author_id": user['id'],
            "author_name": user['name'],
            "author_email": user['email'],
            "avatar_seed": user.get('avatar_seed'),
            "avatar_style": user.get('avatar_style'),
            "image_url": image_url,
            "created_at": created_at,
        }), 201

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@posts_bp.route('/posts/following', methods=['GET'])
def get_following_posts():
    """
    Return posts only from users the logged-in user follows, ordered by newest first.
    Requires a valid session token in the X-Session-ID header.
    """
    session_id = request.headers.get('X-Session-ID')
    user = get_user_from_session(session_id)

    if not user:
        return jsonify({"error": "Authentication required"}), 401

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        offset = request.args.get('offset', default=0, type=int) or 0
        limit = request.args.get('limit', default=20, type=int) or 20
        if offset < 0:
            offset = 0
        if limit <= 0 or limit > 100:
            limit = 20

        # JOIN follows to filter posts to only those whose author the current user follows
        cursor.execute(
            """
            SELECT
                p.id,
                p.title,
                p.body,
                p.author_id,
                u.name AS author_name,
                u.email AS author_email,
                u.avatar_seed,
                u.avatar_style,
                u.profile_picture,
                p.image_url,
                p.created_at
            FROM posts p
            JOIN users u ON p.author_id = u.id
            JOIN follows f ON p.author_id = f.followed_id
            WHERE f.follower_id = %s
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT %s OFFSET %s
            """,
            (user['id'], limit, offset)
        )

        posts = cursor.fetchall()
        for post in posts:
            if isinstance(post.get('created_at'), datetime.datetime):
                post['created_at'] = post['created_at'].isoformat()
        return jsonify(posts)

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@posts_bp.route('/users/<int:user_id>/posts', methods=['GET'])
def get_user_posts(user_id):
    """Return all posts written by a specific user, ordered by newest first, with pagination."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        # Verify the user exists before querying their posts
        cursor.execute(
            "SELECT id FROM users WHERE id = %s",
            (user_id,)
        )

        user = cursor.fetchone()

        if not user:
            return jsonify({"error": "User not found"}), 404

        offset = request.args.get('offset', default=0, type=int) or 0
        limit = request.args.get('limit', default=20, type=int) or 20
        if offset < 0:
            offset = 0
        if limit <= 0 or limit > 100:
            limit = 20

        cursor.execute(
            """
            SELECT
                p.id,
                p.title,
                p.body,
                p.author_id,
                u.name AS author_name,
                u.email AS author_email,
                u.avatar_seed,
                u.avatar_style,
                u.profile_picture,
                p.image_url,
                p.created_at
            FROM posts p
            JOIN users u ON p.author_id = u.id
            WHERE u.id = %s
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT %s OFFSET %s
            """,
            (user_id, limit, offset)
        )

        posts = cursor.fetchall()
        for post in posts:
            if isinstance(post.get('created_at'), datetime.datetime):
                post['created_at'] = post['created_at'].isoformat()

        return jsonify(posts)

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()
