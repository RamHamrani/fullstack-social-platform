"""Posts API routes: creation and the global, following, and per-user feeds."""

import os
import uuid
from pathlib import Path

from flask import Blueprint, jsonify, request
from mysql.connector import Error

from auth import get_current_user, login_required
from db import db_cursor
from services import ServiceError
from services.posts import clean_post_input, create_post, fetch_feed, fetch_post, page_args

UPLOADS_DIR = Path(__file__).resolve().parents[1] / "uploads" / "posts"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "gif", "webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

posts_bp = Blueprint('posts', __name__, url_prefix='/api')


def _viewer_id():
    user = get_current_user()
    return user['id'] if user else None


@posts_bp.route('/posts', methods=['GET'])
def global_feed():
    """Return the newest posts from all users (?before_id=&limit=)."""
    before_id, limit = page_args(request.args)
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(fetch_feed(cursor, _viewer_id(), before_id, limit))


def _save_image(file):
    """Validate and store an uploaded post image. Returns (public_url, path_on_disk)."""
    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in ALLOWED_EXTENSIONS:
        raise ServiceError("File type not allowed. Use JPG, PNG, GIF, or WebP.")

    file.seek(0, os.SEEK_END)  # measure the size without reading the whole file
    size = file.tell()
    file.seek(0)
    if size > MAX_IMAGE_BYTES:
        raise ServiceError("Image too large. Maximum size is 5 MB.")

    # A random filename avoids collisions and hides the original name
    filename = f"{uuid.uuid4().hex}.{ext}"
    path = UPLOADS_DIR / filename
    file.save(str(path))
    return f"/uploads/posts/{filename}", path


def remove_post_image(image_url):
    """Delete a post's uploaded image file, if it has one."""
    if image_url:
        (UPLOADS_DIR / image_url.split('/')[-1]).unlink(missing_ok=True)


@posts_bp.route('/posts', methods=['POST'])
@login_required
def new_post():
    """Create a post from multipart/form-data: title, body (HTML), and an optional image."""
    user = get_current_user()
    title = request.form.get('title')
    body = request.form.get('body')

    # Validate the text before writing any file to disk
    clean_post_input(title, body)

    image_url = image_path = None
    file = request.files.get('image')
    if file and file.filename:
        image_url, image_path = _save_image(file)

    try:
        with db_cursor(dictionary=True) as (conn, cursor):
            post_id = create_post(cursor, user['id'], title, body, image_url)
            conn.commit()
            return jsonify(fetch_post(cursor, post_id, user['id'])), 201
    except Error:
        if image_path:
            image_path.unlink(missing_ok=True)
        raise


@posts_bp.route('/posts/following', methods=['GET'])
@login_required
def following_feed():
    """Return posts only from users the logged-in user follows."""
    user = get_current_user()
    before_id, limit = page_args(request.args)
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(fetch_feed(cursor, user['id'], before_id, limit, following_of=user['id']))


@posts_bp.route('/users/<int:user_id>/posts', methods=['GET'])
def user_posts(user_id):
    """Return the posts written by one user."""
    before_id, limit = page_args(request.args)
    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute("SELECT id FROM users WHERE id = %s", (user_id,))
        if cursor.fetchone() is None:
            return jsonify({"error": "User not found"}), 404
        return jsonify(fetch_feed(cursor, _viewer_id(), before_id, limit, author_id=user_id))
