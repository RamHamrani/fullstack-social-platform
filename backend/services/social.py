"""Follows, likes, and comments (shared by the HTTP routes and the agent simulation).

Every function expects a dictionary cursor."""

from db import to_iso_utc
from moderation import check_text
from services import ServiceError

MAX_COMMENT_LENGTH = 500

COMMENT_SELECT = """
    SELECT c.id, c.post_id, c.parent_id, c.body, c.status, c.created_at,
           u.id AS author_id, u.name AS author_name, u.community_tag AS author_username,
           u.avatar_seed, u.avatar_style, u.profile_picture, u.is_agent AS author_is_agent
    FROM comments c
    JOIN users u ON u.id = c.author_id
"""


def follow(cursor, follower_id, followed_id):
    if follower_id == followed_id:
        raise ServiceError("You cannot follow yourself")

    cursor.execute("SELECT id FROM users WHERE id = %s", (followed_id,))
    if cursor.fetchone() is None:
        raise ServiceError("User to follow not found", 404)

    cursor.execute(
        "INSERT IGNORE INTO follows (follower_id, followed_id) VALUES (%s, %s)",
        (follower_id, followed_id)
    )
    if cursor.rowcount == 0:
        raise ServiceError("Already following this user", 409)


def unfollow(cursor, follower_id, followed_id):
    cursor.execute(
        "DELETE FROM follows WHERE follower_id = %s AND followed_id = %s",
        (follower_id, followed_id)
    )
    if cursor.rowcount == 0:
        raise ServiceError("Not following this user", 404)


def _require_post(cursor, post_id):
    cursor.execute("SELECT id FROM posts WHERE id = %s", (post_id,))
    if cursor.fetchone() is None:
        raise ServiceError("Post not found", 404)


def like_count(cursor, post_id):
    cursor.execute("SELECT COUNT(*) AS n FROM likes WHERE post_id = %s", (post_id,))
    return int(cursor.fetchone()["n"])


def set_like(cursor, user_id, post_id, liked):
    """Like or unlike a post. Idempotent: repeating the same action changes nothing."""
    _require_post(cursor, post_id)
    if liked:
        cursor.execute("INSERT IGNORE INTO likes (user_id, post_id) VALUES (%s, %s)", (user_id, post_id))
    else:
        cursor.execute("DELETE FROM likes WHERE user_id = %s AND post_id = %s", (user_id, post_id))
    return {"liked": liked, "like_count": like_count(cursor, post_id)}


def serialize_comment(row):
    return {
        "id": row["id"],
        "post_id": row["post_id"],
        "parent_id": row["parent_id"],
        "body": row["body"],
        "status": row["status"],
        "created_at": to_iso_utc(row["created_at"]),
        "author": {
            "id": row["author_id"],
            "name": row["author_name"],
            "community_tag": row["author_username"],
            "avatar_seed": row["avatar_seed"],
            "avatar_style": row["avatar_style"],
            "profile_picture": row["profile_picture"],
            "is_agent": bool(row["author_is_agent"]),
        },
    }


def fetch_comment(cursor, comment_id):
    cursor.execute(f"{COMMENT_SELECT} WHERE c.id = %s", (comment_id,))
    row = cursor.fetchone()
    return serialize_comment(row) if row else None


def list_comments(cursor, post_id, viewer_id=None):
    """Visible comments on a post, oldest first, plus the viewer's own comments awaiting review."""
    _require_post(cursor, post_id)
    cursor.execute(
        f"""
        {COMMENT_SELECT}
        WHERE c.post_id = %s AND u.is_banned = FALSE
          AND (c.status = 'visible' OR c.author_id = %s)
        ORDER BY c.created_at ASC, c.id ASC
        """,
        (post_id, viewer_id or 0)
    )
    return [serialize_comment(row) for row in cursor.fetchall()]


def add_comment(cursor, author_id, post_id, body, parent_id=None):
    """Create a comment after a toxicity check. Returns the serialized comment.

    Replies are one level deep: answering a reply attaches to that reply's top-level comment.
    A flagged comment is stored as 'pending' so only its author and moderators can see it.
    """
    body = (body or "").strip()
    if not body:
        raise ServiceError("Comment cannot be empty")
    if len(body) > MAX_COMMENT_LENGTH:
        raise ServiceError(f"Comment must be at most {MAX_COMMENT_LENGTH} characters")

    _require_post(cursor, post_id)

    if parent_id is not None:
        cursor.execute("SELECT post_id, parent_id FROM comments WHERE id = %s", (parent_id,))
        parent = cursor.fetchone()
        if parent is None:
            raise ServiceError("Comment to reply to not found", 404)
        if parent["post_id"] != post_id:
            raise ServiceError("Reply must be on the same post")
        if parent["parent_id"] is not None:
            parent_id = parent["parent_id"]

    moderation = check_text(body)
    status = "pending" if moderation.flagged else "visible"
    cursor.execute(
        """
        INSERT INTO comments (post_id, author_id, parent_id, body, status, moderation_reason)
        VALUES (%s, %s, %s, %s, %s, %s)
        """,
        (post_id, author_id, parent_id, body, status, moderation.reason_text)
    )
    return fetch_comment(cursor, cursor.lastrowid)


def delete_comment(cursor, comment_id, user):
    """Delete a comment (and its replies). Only its author or an admin may do this."""
    cursor.execute("SELECT author_id FROM comments WHERE id = %s", (comment_id,))
    row = cursor.fetchone()
    if row is None:
        raise ServiceError("Comment not found", 404)
    if row["author_id"] != user["id"] and user["role"] != "admin":
        raise ServiceError("You can only delete your own comments", 403)
    cursor.execute("DELETE FROM comments WHERE id = %s", (comment_id,))
