"""Reporting posts and the moderator actions behind the Admin Dashboard. Expects dictionary cursors."""

import json

from mysql.connector import Error

from db import to_iso_utc
from services import ServiceError

MAX_REPORT_REASON_LENGTH = 500
ADMIN_USER_LIST_LIMIT = 50


def report_post(cursor, reporter_id, post_id, reason):
    """File a report against a post. Each user can report a given post once."""
    reason = (reason or "").strip()
    if not reason:
        raise ServiceError("Please say why you are reporting this post")
    if len(reason) > MAX_REPORT_REASON_LENGTH:
        raise ServiceError(f"Reason must be at most {MAX_REPORT_REASON_LENGTH} characters")

    cursor.execute("SELECT author_id FROM posts WHERE id = %s", (post_id,))
    post = cursor.fetchone()
    if post is None:
        raise ServiceError("Post not found", 404)
    if post["author_id"] == reporter_id:
        raise ServiceError("You cannot report your own post")

    try:
        cursor.execute(
            "INSERT INTO reports (post_id, reporter_id, reason) VALUES (%s, %s, %s)",
            (post_id, reporter_id, reason)
        )
    except Error as err:
        if getattr(err, "errno", None) == 1062:
            raise ServiceError("You already reported this post", 409)
        raise


def open_reports(cursor):
    """Reported posts that still need a decision, most-reported first."""
    cursor.execute(
        """
        SELECT p.id AS post_id, p.title, p.body, p.created_at,
               a.id AS author_id, a.name AS author_name, a.community_tag AS author_username,
               a.is_banned AS author_is_banned,
               COUNT(r.id) AS report_count,
               MIN(r.created_at) AS first_reported_at,
               JSON_ARRAYAGG(r.reason) AS reasons
        FROM reports r
        JOIN posts p ON p.id = r.post_id
        JOIN users a ON a.id = p.author_id
        WHERE r.status = 'open'
        GROUP BY p.id
        ORDER BY report_count DESC, first_reported_at ASC
        """
    )
    return [
        {
            "post_id": row["post_id"],
            "title": row["title"],
            "body": row["body"],
            "created_at": to_iso_utc(row["created_at"]),
            "author": {
                "id": row["author_id"],
                "name": row["author_name"],
                "community_tag": row["author_username"],
                "is_banned": bool(row["author_is_banned"]),
            },
            "report_count": int(row["report_count"]),
            "first_reported_at": to_iso_utc(row["first_reported_at"]),
            "reasons": json.loads(row["reasons"]),
        }
        for row in cursor.fetchall()
    ]


def dismiss_reports(cursor, post_id, admin_id):
    """Mark every open report on a post as reviewed without removing the post."""
    cursor.execute(
        """
        UPDATE reports
        SET status = 'dismissed', resolved_by = %s, resolved_at = UTC_TIMESTAMP()
        WHERE post_id = %s AND status = 'open'
        """,
        (admin_id, post_id)
    )
    if cursor.rowcount == 0:
        raise ServiceError("No open reports for this post", 404)


def delete_post(cursor, post_id):
    """Delete a post with its likes, comments, and reports. Returns its image URL (or None)."""
    cursor.execute("SELECT image_url FROM posts WHERE id = %s", (post_id,))
    post = cursor.fetchone()
    if post is None:
        raise ServiceError("Post not found", 404)
    cursor.execute("DELETE FROM posts WHERE id = %s", (post_id,))
    return post["image_url"]


def pending_comments(cursor):
    """Comments the toxicity check held back, oldest first."""
    cursor.execute(
        """
        SELECT c.id, c.body, c.moderation_reason, c.created_at, c.post_id,
               p.title AS post_title,
               u.id AS author_id, u.name AS author_name, u.community_tag AS author_username
        FROM comments c
        JOIN posts p ON p.id = c.post_id
        JOIN users u ON u.id = c.author_id
        WHERE c.status = 'pending'
        ORDER BY c.created_at ASC, c.id ASC
        """
    )
    return [
        {
            "id": row["id"],
            "body": row["body"],
            "moderation_reason": row["moderation_reason"],
            "created_at": to_iso_utc(row["created_at"]),
            "post_id": row["post_id"],
            "post_title": row["post_title"],
            "author": {"id": row["author_id"], "name": row["author_name"], "community_tag": row["author_username"]},
        }
        for row in cursor.fetchall()
    ]


def approve_comment(cursor, comment_id):
    cursor.execute(
        "UPDATE comments SET status = 'visible', moderation_reason = NULL WHERE id = %s AND status = 'pending'",
        (comment_id,)
    )
    if cursor.rowcount == 0:
        raise ServiceError("No pending comment with that id", 404)


def list_users(cursor, query=""):
    """Users for the dashboard (admins may see emails), searchable by name, username, or email."""
    pattern = f"%{query.strip()}%"
    cursor.execute(
        """
        SELECT u.id, u.name, u.email, u.community_tag, u.role, u.is_banned, u.is_agent,
               (SELECT COUNT(*) FROM posts p WHERE p.author_id = u.id) AS post_count,
               (SELECT COUNT(*) FROM reports r JOIN posts p ON p.id = r.post_id
                 WHERE p.author_id = u.id) AS reports_against
        FROM users u
        WHERE u.name LIKE %s OR u.community_tag LIKE %s OR u.email LIKE %s
        ORDER BY reports_against DESC, u.name ASC
        LIMIT %s
        """,
        (pattern, pattern, pattern, ADMIN_USER_LIST_LIMIT)
    )
    return [
        {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "community_tag": row["community_tag"],
            "role": row["role"],
            "is_banned": bool(row["is_banned"]),
            "is_agent": bool(row["is_agent"]),
            "post_count": int(row["post_count"]),
            "reports_against": int(row["reports_against"]),
        }
        for row in cursor.fetchall()
    ]


def _target_user(cursor, user_id, admin):
    cursor.execute("SELECT id, role FROM users WHERE id = %s", (user_id,))
    target = cursor.fetchone()
    if target is None:
        raise ServiceError("User not found", 404)
    if target["id"] == admin["id"]:
        raise ServiceError("You cannot change your own account here")
    return target


def set_banned(cursor, user_id, admin, banned):
    """Ban or unban a user. Banning signs them out everywhere. Admins cannot be banned."""
    target = _target_user(cursor, user_id, admin)
    if banned and target["role"] == "admin":
        raise ServiceError("Remove admin rights before banning this user", 403)
    cursor.execute("UPDATE users SET is_banned = %s WHERE id = %s", (banned, user_id))
    if banned:
        cursor.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))


def set_role(cursor, user_id, admin, role):
    if role not in ("user", "admin"):
        raise ServiceError("Role must be 'user' or 'admin'")
    _target_user(cursor, user_id, admin)
    cursor.execute("UPDATE users SET role = %s WHERE id = %s", (role, user_id))


def make_admin(cursor, email):
    """Promote the account with this email to admin (used by the `make-admin` CLI command)."""
    cursor.execute("UPDATE users SET role = 'admin' WHERE email = %s", ((email or "").strip().lower(),))
    if cursor.rowcount == 0:
        raise ServiceError(f"No user with email {email}", 404)
