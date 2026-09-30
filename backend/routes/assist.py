"""Writing help for logged-in users: auto-correct, post ideas, and comment ideas."""

from flask import Blueprint, jsonify, request

from auth import get_current_user, login_required
from db import db_cursor
from services.assist import comment_ideas, post_ideas, spelling_corrections

assist_bp = Blueprint('assist', __name__, url_prefix='/api')


@assist_bp.route('/assist/spellcheck', methods=['POST'])
@login_required
def spellcheck():
    """Return {corrections: {misspelled: suggestion}} for the text of a draft."""
    text = (request.get_json(silent=True) or {}).get('text') or ''
    return jsonify({"corrections": spelling_corrections(text)})


@assist_bp.route('/assist/post-ideas', methods=['GET'])
@login_required
def ideas_for_posts():
    """Three suggested posts, each {title, body (HTML), text}."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(post_ideas(cursor, get_current_user()['id']))


@assist_bp.route('/posts/<int:post_id>/comment-ideas', methods=['GET'])
@login_required
def ideas_for_comments(post_id):
    """Three suggested replies to a post."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(comment_ideas(cursor, post_id))
