"""Recommendation engine: suggested users (mutual follows) and trending hashtags. Expects dictionary cursors."""

from db import to_iso_utc
from services.users import SUMMARY_COLUMNS, parse_personality, user_summary

DEFAULT_SUGGESTIONS = 5
DEFAULT_TRENDING = 10
TRENDING_WINDOW_HOURS = 24


def _mutual_follow_suggestions(cursor, viewer_id, limit):
    """People followed by the people the viewer follows, ranked by how many of them do."""
    cursor.execute(
        f"""
        SELECT {SUMMARY_COLUMNS},
               COUNT(*) AS mutual_count,
               GROUP_CONCAT(via.name ORDER BY via.name SEPARATOR ', ') AS followed_by
        FROM follows mine                                              -- people I follow
        JOIN follows theirs ON theirs.follower_id = mine.followed_id   -- people they follow
        JOIN users u ON u.id = theirs.followed_id
        JOIN users via ON via.id = mine.followed_id
        WHERE mine.follower_id = %(me)s
          AND theirs.followed_id <> %(me)s
          AND u.is_banned = FALSE
          AND NOT EXISTS (SELECT 1 FROM follows f
                          WHERE f.follower_id = %(me)s AND f.followed_id = theirs.followed_id)
        GROUP BY u.id
        ORDER BY mutual_count DESC, u.id
        LIMIT %(limit)s
        """,
        {"me": viewer_id, "limit": limit}
    )
    return [
        {**user_summary(row), "mutual_count": int(row["mutual_count"]), "followed_by": row["followed_by"].split(", ")}
        for row in cursor.fetchall()
    ]


def _popular_suggestions(cursor, viewer_id, exclude_ids, limit):
    """Cold-start fill: the most-followed users the viewer does not follow yet."""
    exclude_ids = list(exclude_ids) or [0]
    placeholders = ", ".join(["%s"] * len(exclude_ids))
    cursor.execute(
        f"""
        SELECT {SUMMARY_COLUMNS}, COUNT(f.follower_id) AS follower_count
        FROM users u
        LEFT JOIN follows f ON f.followed_id = u.id
        WHERE u.id <> %s AND u.is_banned = FALSE
          AND u.id NOT IN (SELECT followed_id FROM follows WHERE follower_id = %s)
          AND u.id NOT IN ({placeholders})
        GROUP BY u.id
        ORDER BY follower_count DESC, u.id DESC
        LIMIT %s
        """,
        (viewer_id or 0, viewer_id or 0, *exclude_ids, limit)
    )
    return [
        {**user_summary(row), "mutual_count": 0, "followed_by": [], "follower_count": int(row["follower_count"])}
        for row in cursor.fetchall()
    ]


def suggested_users(cursor, viewer_id=None, limit=DEFAULT_SUGGESTIONS):
    """Mutual-follow suggestions first, topped up with popular accounts when there are too few."""
    suggestions = _mutual_follow_suggestions(cursor, viewer_id, limit) if viewer_id else []
    if len(suggestions) < limit:
        taken = {user["id"] for user in suggestions}
        suggestions += _popular_suggestions(cursor, viewer_id, taken, limit - len(suggestions))
    return suggestions


def trending_hashtags(cursor, limit=DEFAULT_TRENDING, hours=TRENDING_WINDOW_HOURS):
    """Hashtags used in the most posts over the last `hours`, ties broken by distinct authors."""
    cursor.execute(
        """
        SELECT ph.tag,
               COUNT(*)                    AS uses,
               COUNT(DISTINCT p.author_id) AS authors,
               MAX(p.created_at)           AS last_used
        FROM post_hashtags ph
        JOIN posts p ON p.id = ph.post_id
        JOIN users u ON u.id = p.author_id
        WHERE p.created_at >= NOW() - INTERVAL %s HOUR
          AND u.is_banned = FALSE
        GROUP BY ph.tag
        ORDER BY uses DESC, authors DESC, last_used DESC
        LIMIT %s
        """,
        (hours, limit)
    )
    return [
        {"tag": row["tag"], "uses": int(row["uses"]), "authors": int(row["authors"]), "last_used": to_iso_utc(row["last_used"])}
        for row in cursor.fetchall()
    ]


def list_agents(cursor):
    """The AI agent accounts with their personalities, for the Discover page."""
    cursor.execute(
        f"""
        SELECT {SUMMARY_COLUMNS}, u.personality
        FROM users u
        WHERE u.is_agent = TRUE AND u.is_banned = FALSE
        ORDER BY u.name
        """
    )
    return [{**user_summary(row), "personality": parse_personality(row["personality"])} for row in cursor.fetchall()]
