"""Users API routes."""

from flask import Blueprint, request, jsonify
from mysql.connector import Error
from db import open_connection
import bcrypt
import secrets

users_bp = Blueprint('users', __name__, url_prefix='/api')


def _bad_request(message):
    return jsonify({"error": message}), 400


@users_bp.route('/signup', methods=['POST'])
def signup():
    """Signup a new user."""
    data = request.get_json(silent=True) or {}

    name = (data.get('name') or '').strip()
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    if not name:
        return _bad_request('Name is required')
    if not email:
        return _bad_request('Email is required')
    if not password:
        return _bad_request('Password is required')

    hashed_password = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor()

        cursor.execute(
            "INSERT INTO users (name, email, password) VALUES (%s, %s, %s)",
            (name, email, hashed_password)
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
            "SELECT id, name, email, password FROM users WHERE email = %s",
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
            "user": {
                "id": user['id'],
                "name": user['name'],
                "email": user['email'],
            },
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
    """Search users by name or email."""
    text = request.args.get('q', '').strip()

    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT id, name, email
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
                COUNT(p.id) AS postsCount
            FROM users u
            LEFT JOIN posts p ON p.author_id = u.id
            GROUP BY u.id, u.name, u.email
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
    """Get a specific user profile by email."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id, name, email FROM users WHERE email = %s",
            (email,)
        )

        user = cursor.fetchone()

        if not user:
            return jsonify({"error": "User not found"}), 404

        return jsonify(user)

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@users_bp.route('/users/<int:user_id>', methods=['GET'])
def get_user(user_id):
    """Get a specific user by ID."""
    conn = None
    cursor = None

    try:
        conn = open_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT id, name, email FROM users WHERE id = %s",
            (user_id,)
        )

        user = cursor.fetchone()

        if not user:
            return jsonify({"error": "User not found"}), 404

        return jsonify(user)

    except Error as err:
        return jsonify({"error": str(err)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()
