"""
Migration tests: init_database() must upgrade the pre-2026 schema in place and be safe to rerun.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import datetime

from db import db_cursor, init_database, to_iso_utc

LEGACY_SCHEMA = [
    """
    CREATE TABLE users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        avatar_seed VARCHAR(255),
        avatar_style VARCHAR(64),
        community_tag VARCHAR(255),
        bio TEXT,
        profile_picture VARCHAR(512)
    )
    """,
    """
    CREATE TABLE sessions (
        user_id INT NOT NULL UNIQUE,
        session_id VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
    """,
    "CREATE INDEX idx_sessions_session_id ON sessions (session_id)",
    """
    CREATE TABLE posts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        author_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        body LONGTEXT NOT NULL,
        image_url VARCHAR(512),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_posts_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    )
    """,
]


def _drop_all_tables(cursor):
    cursor.execute("SET FOREIGN_KEY_CHECKS = 0")
    for table in ["password_resets", "reports", "post_hashtags", "likes", "comments",
                  "follows", "posts", "sessions", "users"]:
        cursor.execute(f"DROP TABLE IF EXISTS {table}")
    cursor.execute("SET FOREIGN_KEY_CHECKS = 1")


def _column_names(cursor, table):
    cursor.execute(f"SHOW COLUMNS FROM {table}")
    return {row[0] for row in cursor.fetchall()}


class TestLegacyMigration:
    """init_database() on a database created by the mid-semester version of the app."""

    def test_upgrades_legacy_schema_and_data(self, database):
        """Arrange: legacy tables and messy data. Act: migrate twice. Assert: new schema, data kept."""
        # Arrange
        with db_cursor() as (conn, cursor):
            _drop_all_tables(cursor)
            for statement in LEGACY_SCHEMA:
                cursor.execute(statement)
            cursor.executemany(
                "INSERT INTO users (name, email, password, community_tag, bio) VALUES (%s, %s, 'x', %s, %s)",
                [
                    ("Ann", "john.doe@a.com", "@john.doe", None),  # invalid characters
                    ("Bob", "bob@b.com", "@Bob", "hi"),              # uppercase
                    ("Cat", "bob@c.com", None, None),                # missing, collides with @bob
                ],
            )
            cursor.execute("INSERT INTO sessions (user_id, session_id) VALUES (1, 'legacy-token')")
            cursor.execute(
                "INSERT INTO posts (author_id, title, body) VALUES "
                "(1, 'T', '<p>Match day #Derby #derby<img src=x onerror=\"alert(1)\"></p>')"
            )
            conn.commit()

        # Act
        init_database()
        init_database()  # a second run must be a no-op

        # Assert
        with db_cursor(dictionary=True) as (_conn, cursor):
            cursor.execute("SELECT id, community_tag, bio, avatar_seed, role, is_agent FROM users ORDER BY id")
            users = cursor.fetchall()
            assert [u["community_tag"] for u in users] == ["@john_doe", "@bob", "@bob_3"]
            assert all(u["avatar_seed"] for u in users)
            assert all(u["bio"] is not None for u in users)
            assert {u["role"] for u in users} == {"user"}

            cursor.execute("SELECT session_id, expires_at FROM sessions")
            session = cursor.fetchone()
            assert session["session_id"] == "legacy-token"
            assert session["expires_at"] is not None

            cursor.execute("SELECT tag FROM post_hashtags")
            assert [row["tag"] for row in cursor.fetchall()] == ["derby"]

            cursor.execute("SELECT body FROM posts")
            assert cursor.fetchone()["body"] == "<p>Match day #Derby #derby</p>"

        with db_cursor() as (_conn, cursor):
            assert {"role", "is_banned", "is_agent", "personality"} <= _column_names(cursor, "users")
            for table in ["likes", "comments", "reports", "password_resets", "follows"]:
                cursor.execute(f"SHOW TABLES LIKE '{table}'")
                assert cursor.fetchone() is not None

        # A second session for the same user is now allowed
        with db_cursor() as (conn, cursor):
            cursor.execute(
                "INSERT INTO sessions (session_id, user_id, expires_at) VALUES ('second', 1, UTC_TIMESTAMP())"
            )
            conn.commit()


class TestTimestampSerialization:
    """to_iso_utc() marks MySQL's naive UTC datetimes as UTC for the browser."""

    def test_naive_datetime_gets_z_suffix(self):
        """Arrange: naive datetime. Act: serialize. Assert: ISO string ending in Z."""
        # Act + Assert
        assert to_iso_utc(datetime.datetime(2026, 9, 19, 12, 30, 5, 123)) == "2026-09-19T12:30:05Z"

    def test_non_datetime_passes_through(self):
        """Arrange: None. Act: serialize. Assert: None."""
        # Act + Assert
        assert to_iso_utc(None) is None
