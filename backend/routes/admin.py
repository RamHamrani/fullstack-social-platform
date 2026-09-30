"""Admin Dashboard API: reported posts, held comments, and user bans. Every route needs an admin."""

from flask import Blueprint, jsonify, request

from auth import admin_required, get_current_user
from db import db_cursor
from routes.posts import remove_post_image
from services.admin import (approve_comment, delete_post, dismiss_reports, list_users, open_reports,
                            pending_comments, set_banned, set_role)

admin_bp = Blueprint('admin', __name__, url_prefix='/api/admin')


@admin_bp.route('/reports', methods=['GET'])
@admin_required
def get_reports():
    """Reported posts awaiting a decision, grouped per post."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(open_reports(cursor))


@admin_bp.route('/posts/<int:post_id>/dismiss-reports', methods=['POST'])
@admin_required
def dismiss_post_reports(post_id):
    """Keep the post and close its open reports."""
    with db_cursor(dictionary=True) as (conn, cursor):
        dismiss_reports(cursor, post_id, get_current_user()['id'])
        conn.commit()
    return jsonify({"message": "Reports dismissed"})


@admin_bp.route('/posts/<int:post_id>', methods=['DELETE'])
@admin_required
def remove_post(post_id):
    """Delete an offending post (its reports, comments, and likes go with it)."""
    with db_cursor(dictionary=True) as (conn, cursor):
        image_url = delete_post(cursor, post_id)
        conn.commit()

    remove_post_image(image_url)
    return jsonify({"message": "Post deleted"})


@admin_bp.route('/comments/pending', methods=['GET'])
@admin_required
def get_pending_comments():
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(pending_comments(cursor))


@admin_bp.route('/comments/<int:comment_id>/approve', methods=['POST'])
@admin_required
def approve(comment_id):
    """Publish a comment the toxicity check held back."""
    with db_cursor(dictionary=True) as (conn, cursor):
        approve_comment(cursor, comment_id)
        conn.commit()
    return jsonify({"message": "Comment approved"})


@admin_bp.route('/users', methods=['GET'])
@admin_required
def get_users():
    """Users with moderation details. Accepts ?q= to search name, username, or email."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(list_users(cursor, request.args.get('q', '')))


def _change_ban(user_id, banned):
    with db_cursor(dictionary=True) as (conn, cursor):
        set_banned(cursor, user_id, get_current_user(), banned)
        conn.commit()
    return jsonify({"message": "User banned" if banned else "User unbanned"})


@admin_bp.route('/users/<int:user_id>/ban', methods=['POST'])
@admin_required
def ban_user(user_id):
    """Ban a user: they are logged out, cannot log in, and their posts disappear from feeds."""
    return _change_ban(user_id, True)


@admin_bp.route('/users/<int:user_id>/unban', methods=['POST'])
@admin_required
def unban_user(user_id):
    return _change_ban(user_id, False)


@admin_bp.route('/users/<int:user_id>/role', methods=['POST'])
@admin_required
def change_role(user_id):
    """Designate a user as a moderator ({"role": "admin"}) or remove the role ({"role": "user"})."""
    role = (request.get_json(silent=True) or {}).get('role')
    with db_cursor(dictionary=True) as (conn, cursor):
        set_role(cursor, user_id, get_current_user(), role)
        conn.commit()
    return jsonify({"message": f"Role set to {role}"})
