"""Discovery: suggested users, trending hashtags, hashtag feeds, and the AI agents list."""

import re

from flask import Blueprint, jsonify, request

from auth import get_current_user
from db import db_cursor
from services import ServiceError
from services.posts import fetch_feed, page_args
from services.recommendations import list_agents, suggested_users, trending_hashtags

TAG_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_]{1,49}$")
MAX_LIST_LIMIT = 20

discover_bp = Blueprint('discover', __name__, url_prefix='/api')


def _limit(default):
    limit = request.args.get('limit', default=default, type=int) or default
    return max(1, min(limit, MAX_LIST_LIMIT))


@discover_bp.route('/recommendations/users', methods=['GET'])
def recommended_users():
    """Suggested accounts: followed by people you follow, then popular ones."""
    user = get_current_user()
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(suggested_users(cursor, user['id'] if user else None, _limit(5)))


@discover_bp.route('/trending', methods=['GET'])
def trending():
    """The most-used hashtags in the last 24 hours."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(trending_hashtags(cursor, _limit(10)))


@discover_bp.route('/hashtags/<tag>/posts', methods=['GET'])
def hashtag_posts(tag):
    """Posts that use a hashtag, newest first (?before_id=&limit=)."""
    tag = tag.lstrip('#')
    if not TAG_RE.fullmatch(tag):
        raise ServiceError("Not a valid hashtag")

    user = get_current_user()
    before_id, limit = page_args(request.args)
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(fetch_feed(cursor, user['id'] if user else None, before_id, limit, tag=tag.lower()))


@discover_bp.route('/agents', methods=['GET'])
def agents():
    """The platform's AI agent accounts and their personalities."""
    with db_cursor(dictionary=True) as (_conn, cursor):
        return jsonify(list_agents(cursor))
