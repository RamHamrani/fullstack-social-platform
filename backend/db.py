"""Database connection, table creation, and idempotent schema migrations."""

import datetime
import os
import random
import secrets
from contextlib import contextmanager
from pathlib import Path

import mysql.connector
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

DB_SETTINGS = {
    "host": os.getenv("DB_HOST", "localhost"),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", "1234"),
    "database": os.getenv("DB_NAME", "hw2"),
    # Every connection works in UTC so TIMESTAMP values and NOW() agree across servers
    "time_zone": "+00:00",
}

AVATAR_STYLES = ["identicon", "initials", "bottts", "pixel-art", "avataaars", "jdenticon", "adventurer"]


def open_connection():
    """Open and return a MySQL database connection."""
    return mysql.connector.connect(**DB_SETTINGS)


@contextmanager
def db_cursor(dictionary=False):
    """Yield (connection, cursor) and always close both afterwards."""
    conn = open_connection()
    cursor = conn.cursor(dictionary=dictionary)
    try:
        yield conn, cursor
    finally:
        cursor.close()
        conn.close()


def to_iso_utc(value):
    """Serialize a naive UTC datetime from MySQL as ISO-8601 with a 'Z' suffix."""
    if isinstance(value, datetime.datetime):
        return value.replace(tzinfo=None).isoformat(timespec="seconds") + "Z"
    return value


def random_avatar():
    """Return a random (seed, style) pair for a DiceBear avatar."""
    return secrets.token_hex(8), random.choice(AVATAR_STYLES)


def _open_server_connection():
    """Open a MySQL connection before a database is selected."""
    settings = DB_SETTINGS.copy()
    settings.pop("database", None)
    return mysql.connector.connect(**settings)


def ensure_database_exists():
    """Create the application database if it is missing."""
    conn = _open_server_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            f"CREATE DATABASE IF NOT EXISTS `{DB_SETTINGS['database']}` "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )
        conn.commit()
    finally:
        cursor.close()
        conn.close()


def _table_exists(cursor, table_name):
    cursor.execute(
        """
        SELECT COUNT(*)
        FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
        """,
        (DB_SETTINGS["database"], table_name)
    )
    return cursor.fetchone()[0] > 0


def _column_exists(cursor, table_name, column_name):
    cursor.execute(
        """
        SELECT COUNT(*)
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s AND COLUMN_NAME = %s
        """,
        (DB_SETTINGS["database"], table_name, column_name)
    )
    return cursor.fetchone()[0] > 0


def _index_exists(cursor, table_name, index_name):
    cursor.execute(
        """
        SELECT COUNT(*)
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s AND INDEX_NAME = %s
        """,
        (DB_SETTINGS["database"], table_name, index_name)
    )
    return cursor.fetchone()[0] > 0


def _add_column_if_missing(cursor, table_name, column_name, definition):
    if not _column_exists(cursor, table_name, column_name):
        cursor.execute(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {definition}")


def _create_index_if_missing(cursor, table_name, index_name, columns, unique=False):
    if not _index_exists(cursor, table_name, index_name):
        kind = "UNIQUE INDEX" if unique else "INDEX"
        cursor.execute(f"CREATE {kind} {index_name} ON {table_name} ({columns})")


def _migrate_users(cursor):
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL
        )
        """
    )
    _add_column_if_missing(cursor, "users", "avatar_seed", "VARCHAR(255)")
    _add_column_if_missing(cursor, "users", "avatar_style", "VARCHAR(64)")
    _add_column_if_missing(cursor, "users", "community_tag", "VARCHAR(255)")
    _add_column_if_missing(cursor, "users", "bio", "TEXT")
    _add_column_if_missing(cursor, "users", "profile_picture", "VARCHAR(512)")
    _add_column_if_missing(cursor, "users", "role", "ENUM('user', 'admin') NOT NULL DEFAULT 'user'")
    _add_column_if_missing(cursor, "users", "is_banned", "BOOLEAN NOT NULL DEFAULT FALSE")
    _add_column_if_missing(cursor, "users", "is_agent", "BOOLEAN NOT NULL DEFAULT FALSE")
    _add_column_if_missing(cursor, "users", "personality", "JSON NULL")

    if not _index_exists(cursor, "users", "email"):
        cursor.execute("ALTER TABLE users ADD UNIQUE INDEX email (email)")

    cursor.execute("SELECT id FROM users WHERE avatar_seed IS NULL OR avatar_seed = ''")
    for (user_id,) in cursor.fetchall():
        cursor.execute(
            "UPDATE users SET avatar_seed = %s, avatar_style = %s WHERE id = %s",
            (*random_avatar(), user_id)
        )

    cursor.execute("UPDATE users SET bio = '' WHERE bio IS NULL")

    # Usernames (community_tag) become validated and unique; normalize existing rows once
    if not _index_exists(cursor, "users", "uq_users_community_tag"):
        from validation import normalize_username, username_from_email

        cursor.execute("SELECT id, email, community_tag FROM users ORDER BY id")
        taken = set()
        for user_id, email, tag in cursor.fetchall():
            handle = normalize_username(tag) or username_from_email(email or f"user{user_id}")
            suffix = 1
            base = handle
            while handle in taken:
                ending = f"_{user_id}" if suffix == 1 else f"_{user_id}_{suffix}"
                handle = f"@{base[1:][:30 - len(ending)]}{ending}"
                suffix += 1
            taken.add(handle)
            cursor.execute("UPDATE users SET community_tag = %s WHERE id = %s", (handle, user_id))
        cursor.execute("CREATE UNIQUE INDEX uq_users_community_tag ON users (community_tag)")


def _migrate_sessions(cursor):
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            session_id VARCHAR(255) NOT NULL PRIMARY KEY,
            user_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expires_at DATETIME NOT NULL,
            INDEX idx_sessions_user_id (user_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )

    # Older databases allowed one session per user and had no expiry
    if not _column_exists(cursor, "sessions", "expires_at"):
        cursor.execute("ALTER TABLE sessions ADD COLUMN expires_at DATETIME NULL")
        cursor.execute("UPDATE sessions SET expires_at = DATE_ADD(created_at, INTERVAL 7 DAY)")
        cursor.execute("ALTER TABLE sessions MODIFY expires_at DATETIME NOT NULL")
    if _index_exists(cursor, "sessions", "user_id"):
        _create_index_if_missing(cursor, "sessions", "idx_sessions_user_id", "user_id")
        cursor.execute("ALTER TABLE sessions DROP INDEX user_id")
    if not _index_exists(cursor, "sessions", "PRIMARY"):
        cursor.execute("ALTER TABLE sessions ADD PRIMARY KEY (session_id)")
    if _index_exists(cursor, "sessions", "idx_sessions_session_id"):
        cursor.execute("DROP INDEX idx_sessions_session_id ON sessions")


def _migrate_posts(cursor):
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS posts (
            id INT AUTO_INCREMENT PRIMARY KEY,
            author_id INT NOT NULL,
            title VARCHAR(255) NOT NULL,
            body LONGTEXT NOT NULL,
            image_url VARCHAR(512),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT fk_posts_author
                FOREIGN KEY (author_id) REFERENCES users(id)
                ON DELETE CASCADE
        )
        """
    )
    _add_column_if_missing(cursor, "posts", "created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP")
    _add_column_if_missing(cursor, "posts", "image_url", "VARCHAR(512)")
    _create_index_if_missing(cursor, "posts", "idx_posts_author_id", "author_id")
    _create_index_if_missing(cursor, "posts", "idx_posts_created_at", "created_at")


def _create_social_tables(cursor):
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS follows (
            follower_id INT NOT NULL,
            followed_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (follower_id, followed_id),
            FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (followed_id) REFERENCES users(id) ON DELETE CASCADE,
            CHECK (follower_id != followed_id)
        )
        """
    )
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS likes (
            user_id INT NOT NULL,
            post_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, post_id),
            INDEX idx_likes_post_id (post_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
        )
        """
    )
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS comments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            post_id INT NOT NULL,
            author_id INT NOT NULL,
            parent_id INT NULL,
            body VARCHAR(500) NOT NULL,
            status ENUM('visible', 'pending') NOT NULL DEFAULT 'visible',
            moderation_reason VARCHAR(255) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_comments_post_created (post_id, created_at),
            FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
            FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE
        )
        """
    )
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS reports (
            id INT AUTO_INCREMENT PRIMARY KEY,
            post_id INT NOT NULL,
            reporter_id INT NOT NULL,
            reason VARCHAR(500) NOT NULL,
            status ENUM('open', 'dismissed') NOT NULL DEFAULT 'open',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            resolved_by INT NULL,
            resolved_at DATETIME NULL,
            UNIQUE KEY uq_reports_post_reporter (post_id, reporter_id),
            FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
            FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
        )
        """
    )
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS password_resets (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            token_hash CHAR(64) NOT NULL UNIQUE,
            expires_at DATETIME NOT NULL,
            used_at DATETIME NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )


def _create_ai_usage(cursor):
    """One row counting Gemini API calls, so the free-tier budget is shared by every process."""
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS ai_usage (
            id         TINYINT NOT NULL PRIMARY KEY,
            calls_used INT NOT NULL DEFAULT 0,
            usage_date DATE NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
        """
    )
    # The quota day (Pacific time) that calls_used counts; added when the budget became daily
    _add_column_if_missing(cursor, "ai_usage", "usage_date", "DATE NULL AFTER calls_used")
    cursor.execute("INSERT IGNORE INTO ai_usage (id, calls_used) VALUES (1, 0)")


def _migrate_post_content(cursor):
    is_upgrade = not _table_exists(cursor, "post_hashtags")
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS post_hashtags (
            post_id INT NOT NULL,
            tag VARCHAR(64) NOT NULL,
            PRIMARY KEY (post_id, tag),
            INDEX idx_post_hashtags_tag (tag),
            FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
        )
        """
    )
    if is_upgrade:
        # Posts written before sanitizing existed may hold unsafe HTML; clean them and index their tags once
        from services.posts import sanitize_html, save_hashtags

        cursor.execute("SELECT id, body FROM posts")
        for post_id, body in cursor.fetchall():
            clean_body = sanitize_html(body)
            if clean_body != body:
                cursor.execute("UPDATE posts SET body = %s WHERE id = %s", (clean_body, post_id))
            save_hashtags(cursor, post_id, clean_body)


def init_database():
    """Create and upgrade every table the app uses. Safe to run repeatedly."""
    ensure_database_exists()

    with db_cursor() as (conn, cursor):
        _migrate_users(cursor)
        _migrate_sessions(cursor)
        _migrate_posts(cursor)
        _create_social_tables(cursor)
        _create_ai_usage(cursor)
        _migrate_post_content(cursor)
        conn.commit()

    print("Database tables initialized successfully.")
