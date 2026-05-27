"""Database connection, initialization, and seeding logic."""

import os
from pathlib import Path
import bcrypt
import mysql.connector
import requests
from dotenv import load_dotenv
from mysql.connector import Error

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

DB_SETTINGS = {
    "host": os.getenv("DB_HOST", "localhost"),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", "1234"),
    "database": os.getenv("DB_NAME", "hw2"),
}


def open_connection():
    """Open and return a MySQL database connection."""
    return mysql.connector.connect(**DB_SETTINGS)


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


def _foreign_key_exists(cursor, table_name, constraint_name):
    cursor.execute(
        """
        SELECT COUNT(*)
        FROM information_schema.TABLE_CONSTRAINTS
        WHERE TABLE_SCHEMA = %s
          AND TABLE_NAME = %s
          AND CONSTRAINT_NAME = %s
          AND CONSTRAINT_TYPE = 'FOREIGN KEY'
        """,
        (DB_SETTINGS["database"], table_name, constraint_name)
    )
    return cursor.fetchone()[0] > 0


def init_database():
    """Create and upgrade database tables used by the app."""
    ensure_database_exists()
    conn = open_connection()
    cursor = conn.cursor()

    try:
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

        if not _column_exists(cursor, "users", "password"):
            cursor.execute(
                "ALTER TABLE users ADD COLUMN password VARCHAR(255)"
            )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                user_id INT NOT NULL UNIQUE,
                session_id VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )

        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS posts (
                id INT AUTO_INCREMENT PRIMARY KEY,
                author_id INT NOT NULL,
                title VARCHAR(255) NOT NULL,
                body LONGTEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_posts_author
                    FOREIGN KEY (author_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
            """
        )

        if not _column_exists(cursor, "posts", "created_at"):
            cursor.execute(
                """
                ALTER TABLE posts
                ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                """
            )

        if not _index_exists(cursor, "users", "email"):
            cursor.execute("ALTER TABLE users ADD UNIQUE INDEX email (email)")

        if not _index_exists(cursor, "posts", "idx_posts_author_id"):
            cursor.execute("CREATE INDEX idx_posts_author_id ON posts (author_id)")

        if not _index_exists(cursor, "sessions", "idx_sessions_session_id"):
            cursor.execute("CREATE INDEX idx_sessions_session_id ON sessions (session_id)")

        if not _foreign_key_exists(cursor, "posts", "fk_posts_author"):
            cursor.execute(
                """
                ALTER TABLE posts
                ADD CONSTRAINT fk_posts_author
                FOREIGN KEY (author_id) REFERENCES users(id)
                ON DELETE CASCADE
                """
            )

        conn.commit()
        print("Database tables initialized successfully.")
    except Error as err:
        print(f"Database initialization error: {err}")
    finally:
        cursor.close()
        conn.close()


def seed_database():
    """Seed database with sample data from JSONPlaceholder API."""
    conn = open_connection()
    cursor = conn.cursor()

    seed_password = bcrypt.hashpw(b"seed-password", bcrypt.gensalt()).decode("utf-8")

    try:
        users = requests.get("https://jsonplaceholder.typicode.com/users", timeout=15).json()

        for api_user in users:
            cursor.execute(
                """
                INSERT INTO users (name, email, password)
                VALUES (%s, %s, %s)
                ON DUPLICATE KEY UPDATE name = VALUES(name)
                """,
                (api_user["name"], api_user["email"], seed_password)
            )

            cursor.execute(
                "SELECT id FROM users WHERE email = %s",
                (api_user["email"],)
            )
            local_user_id = cursor.fetchone()[0]

            posts = requests.get(
                f"https://jsonplaceholder.typicode.com/posts?userId={api_user['id']}",
                timeout=15
            ).json()

            for post in posts:
                cursor.execute(
                    """
                    INSERT INTO posts (title, body, author_id)
                    VALUES (%s, %s, %s)
                    """,
                    (post["title"], post["body"], local_user_id)
                )

        conn.commit()
        print(f"Seed completed: {len(users)} users with posts were added.")
    except Error as err:
        print(f"Seed error: {err}")
    finally:
        cursor.close()
        conn.close()
