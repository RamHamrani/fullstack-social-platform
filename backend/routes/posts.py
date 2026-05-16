"""Posts API routes."""

from flask import Blueprint, request, jsonify
from mysql.connector import Error
from db import open_connection

posts_bp = Blueprint('posts', __name__, url_prefix='/api')


def get_user_from_session(session_id):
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
    """Get all posts from all users, ordered by newest first."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        query = """
            SELECT 
                p.id,
                p.title,
                p.body,
                p.author_id,
                u.name AS author_name,
                u.email AS author_email
            FROM posts p
            JOIN users u ON p.author_id = u.id
            ORDER BY p.created_at DESC, p.id DESC
        """

        cursor.execute(query)
        return jsonify(cursor.fetchall())

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


def create_post():
    """Create a new post."""
    payload = request.get_json(silent=True) or {}
    session_id = request.headers.get('X-Session-ID') or payload.get('session_id')
    user = get_user_from_session(session_id)

    if not user:
        return jsonify({"error": "Authentication required"}), 401

    title = (payload.get('title') or '').strip()
    body = (payload.get('body') or '').strip()

    if not title:
        return jsonify({"error": "Title is required"}), 400
    if not body:
        return jsonify({"error": "Body is required"}), 400

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()

        cursor.execute(
            """
            INSERT INTO posts (title, body, author_id)
            VALUES (%s, %s, %s)
            """,
            (title, body, user['id'])
        )

        conn.commit()
        post_id = cursor.lastrowid

        return jsonify({
            "id": post_id,
            "title": title,
            "body": body,
            "author_id": user['id'],
            "author_name": user['name'],
            "author_email": user['email'],
        }), 201

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@posts_bp.route('/users/<int:user_id>/posts', methods=['GET'])
def get_user_posts(user_id):
    """Get all posts written by a specific user."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id FROM users WHERE id = %s",
            (user_id,)
        )

        user = cursor.fetchone()

        if not user:
            return jsonify({"error": "User not found"}), 404

        cursor.execute(
            """
            SELECT 
                p.id,
                p.title,
                p.body,
                p.author_id,
                u.name AS author_name,
                u.email AS author_email
            FROM posts p
            JOIN users u ON p.author_id = u.id
            WHERE u.id = %s
            ORDER BY p.created_at DESC, p.id DESC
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
