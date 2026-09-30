"""Likes, comments, and reports on posts."""

from flask import Blueprint, jsonify, request

from auth import get_current_user, login_required
from db import db_cursor
from services import ServiceError
from services.admin import report_post
from services.social import add_comment, delete_comment, list_comments, set_like

social_bp = Blueprint('social', __name__, url_prefix='/api')


@social_bp.route('/posts/<int:post_id>/like', methods=['POST', 'DELETE'])
@login_required
def like_post(post_id):
    """POST likes a post, DELETE removes the like. Returns {liked, like_count}."""
    user = get_current_user()
    with db_cursor(dictionary=True) as (conn, cursor):
        result = set_like(cursor, user['id'], post_id, liked=request.method == 'POST')
        conn.commit()
    return jsonify(result)


@social_bp.route('/posts/<int:post_id>/comments', methods=['GET'])
def get_comments(post_id):
    """Visible comments on a post, oldest first, including the viewer's own pending ones."""
    user = get_current_user()
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(list_comments(cursor, post_id, user['id'] if user else None))


@social_bp.route('/posts/<int:post_id>/comments', methods=['POST'])
@login_required
def create_comment(post_id):
    """Add a comment or reply. 201 when published, 202 when held for review."""
    user = get_current_user()
    payload = request.get_json(silent=True) or {}

    parent_id = payload.get('parent_id')
    if parent_id is not None:
        try:
            parent_id = int(parent_id)
        except (TypeError, ValueError):
            raise ServiceError('parent_id must be an integer')

    with db_cursor(dictionary=True) as (conn, cursor):
        comment = add_comment(cursor, user['id'], post_id, payload.get('body'), parent_id)
        conn.commit()

    if comment['status'] == 'pending':
        return jsonify({
            "comment": comment,
            "message": "Your comment was held for review by a moderator.",
        }), 202
    return jsonify({"comment": comment}), 201


@social_bp.route('/comments/<int:comment_id>', methods=['DELETE'])
@login_required
def remove_comment(comment_id):
    """Delete a comment and its replies (author or admin only)."""
    with db_cursor(dictionary=True) as (conn, cursor):
        delete_comment(cursor, comment_id, get_current_user())
        conn.commit()
    return jsonify({"message": "Comment deleted"})


@social_bp.route('/posts/<int:post_id>/report', methods=['POST'])
@login_required
def flag_post(post_id):
    """Flag a post for moderator review with a short reason."""
    reason = (request.get_json(silent=True) or {}).get('reason')
    with db_cursor(dictionary=True) as (conn, cursor):
        report_post(cursor, get_current_user()['id'], post_id, reason)
        conn.commit()
    return jsonify({"message": "Thanks, a moderator will review this post."}), 201
