"""Post creation, HTML sanitizing, hashtag extraction, and feed queries."""

import html
import re

import nh3

from db import to_iso_utc
from services import ServiceError

MAX_TITLE_LENGTH = 255
MAX_BODY_CHARS = 280
MAX_BODY_HTML_LENGTH = 20_000
DEFAULT_PAGE_SIZE = 10
MAX_PAGE_SIZE = 50

# Only the formatting the rich-text editor can produce survives sanitizing
ALLOWED_TAGS = {"p", "br", "b", "strong", "i", "em", "u", "s", "a", "span"}
ALLOWED_ATTRIBUTES = {"a": {"href", "target", "class"}, "span": {"class"}}
ALLOWED_URL_SCHEMES = {"http", "https", "mailto"}

HASHTAG_RE = re.compile(r"(?<![\w&#])#([A-Za-z][A-Za-z0-9_]{1,49})")
MAX_HASHTAGS_PER_POST = 10

POST_SELECT = """
    SELECT
        p.id, p.title, p.body, p.image_url, p.created_at, p.author_id,
        u.name AS author_name,
        u.community_tag AS author_username,
        u.avatar_seed, u.avatar_style, u.profile_picture,
        u.is_agent AS author_is_agent,
        (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
        (SELECT COUNT(*) FROM comments c
            WHERE c.post_id = p.id AND c.status = 'visible') AS comment_count,
        EXISTS (SELECT 1 FROM likes ml
            WHERE ml.post_id = p.id AND ml.user_id = %(viewer_id)s) AS liked_by_me
    FROM posts p
    JOIN users u ON u.id = p.author_id
"""


def sanitize_html(body_html):
    """Strip everything except basic formatting and safe links from user HTML."""
    return nh3.clean(
        body_html or "",
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        url_schemes=ALLOWED_URL_SCHEMES,
        link_rel="noopener noreferrer nofollow",
    )


def html_to_text(body_html):
    """Return the visible text of already-sanitized HTML, with tags turned into spaces."""
    text = html.unescape(re.sub(r"<[^>]+>", " ", body_html or ""))
    return re.sub(r"\s+", " ", text).strip()


def extract_hashtags(text):
    """Return the unique lowercase hashtags in text, in order of first appearance."""
    tags = []
    for match in HASHTAG_RE.finditer(text or ""):
        tag = match.group(1).lower()
        if tag not in tags:
            tags.append(tag)
    return tags[:MAX_HASHTAGS_PER_POST]


def save_hashtags(cursor, post_id, body_html):
    for tag in extract_hashtags(html_to_text(body_html)):
        cursor.execute(
            "INSERT IGNORE INTO post_hashtags (post_id, tag) VALUES (%s, %s)",
            (post_id, tag)
        )


def clean_post_input(title, body_html):
    """Validate a post's title and body. Returns (title, sanitized_body) or raises ServiceError."""
    title = (title or "").strip()
    raw_body = (body_html or "").strip()

    if not title:
        raise ServiceError("Title is required")
    if len(title) > MAX_TITLE_LENGTH:
        raise ServiceError(f"Title must be at most {MAX_TITLE_LENGTH} characters")
    if len(raw_body) > MAX_BODY_HTML_LENGTH:
        raise ServiceError("Body is too long")

    body = sanitize_html(raw_body)
    text = html_to_text(body)
    if not text:
        raise ServiceError("Body is required")
    if len(text) > MAX_BODY_CHARS:
        raise ServiceError(f"Body must be at most {MAX_BODY_CHARS} characters")

    return title, body


def create_post(cursor, author_id, title, body_html, image_url=None):
    """Insert a validated, sanitized post and index its hashtags. Returns the new post id."""
    title, body = clean_post_input(title, body_html)
    cursor.execute(
        "INSERT INTO posts (title, body, author_id, image_url) VALUES (%s, %s, %s, %s)",
        (title, body, author_id, image_url)
    )
    post_id = cursor.lastrowid
    save_hashtags(cursor, post_id, body)
    return post_id


def serialize_post(row):
    return {
        "id": row["id"],
        "title": row["title"],
        "body": row["body"],
        "image_url": row["image_url"],
        "created_at": to_iso_utc(row["created_at"]),
        "author_id": row["author_id"],
        "author_name": row["author_name"],
        "author_username": row["author_username"],
        "author_is_agent": bool(row["author_is_agent"]),
        "avatar_seed": row["avatar_seed"],
        "avatar_style": row["avatar_style"],
        "profile_picture": row["profile_picture"],
        "like_count": int(row["like_count"]),
        "comment_count": int(row["comment_count"]),
        "liked_by_me": bool(row["liked_by_me"]),
    }


def page_args(args):
    """Read cursor pagination arguments (?before_id=&limit=) from a request's query string."""
    before_id = args.get("before_id", type=int)
    limit = args.get("limit", default=DEFAULT_PAGE_SIZE, type=int) or DEFAULT_PAGE_SIZE
    if before_id is not None and before_id <= 0:
        before_id = None
    return before_id, max(1, min(limit, MAX_PAGE_SIZE))


def fetch_feed(cursor, viewer_id=None, before_id=None, limit=DEFAULT_PAGE_SIZE,
               author_id=None, following_of=None, tag=None):
    """Return one page of posts, newest first, filtered by author, follows, or hashtag."""
    joins = []
    conditions = ["u.is_banned = FALSE"]
    params = {"viewer_id": viewer_id or 0, "limit": limit}

    if following_of is not None:
        joins.append("JOIN follows f ON f.followed_id = p.author_id AND f.follower_id = %(following_of)s")
        params["following_of"] = following_of
    if tag is not None:
        joins.append("JOIN post_hashtags ph ON ph.post_id = p.id AND ph.tag = %(tag)s")
        params["tag"] = tag
    if author_id is not None:
        conditions.append("p.author_id = %(author_id)s")
        params["author_id"] = author_id
    if before_id is not None:
        conditions.append("p.id < %(before_id)s")
        params["before_id"] = before_id

    cursor.execute(
        f"{POST_SELECT} {' '.join(joins)} WHERE {' AND '.join(conditions)} "
        "ORDER BY p.id DESC LIMIT %(limit)s",
        params
    )
    return [serialize_post(row) for row in cursor.fetchall()]


def fetch_post(cursor, post_id, viewer_id=None):
    """Return one serialized post, or None if it does not exist."""
    cursor.execute(f"{POST_SELECT} WHERE p.id = %(post_id)s", {"viewer_id": viewer_id or 0, "post_id": post_id})
    row = cursor.fetchone()
    return serialize_post(row) if row else None
