"""Shared pytest fixtures: a throwaway MySQL test database, user factories, and login helpers."""

import itertools
import os
import sys
from pathlib import Path

import bcrypt
import pytest
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

# Point every connection at a separate database *before* db.DB_SETTINGS is built on import
load_dotenv(BACKEND_DIR.parent / ".env")
os.environ["DB_NAME"] = os.getenv("TEST_DB_NAME") or f"{os.getenv('DB_NAME', 'hw2')}_test"
# Never call the Gemini API from tests, whatever is in .env: the writer falls back to templates
os.environ["GEMINI_API_KEY"] = ""

from app import app as flask_app  # noqa: E402
from auth import USER_COLUMNS, create_session  # noqa: E402
from db import DB_SETTINGS, db_cursor, init_database  # noqa: E402

if not DB_SETTINGS["database"].endswith("_test"):
    raise RuntimeError("Refusing to run tests against a database whose name does not end in _test")

TABLES = ["password_resets", "reports", "post_hashtags", "likes", "comments",
          "follows", "posts", "sessions", "users", "ai_usage"]

TEST_PASSWORD = "password123"
# Low bcrypt cost keeps factories fast; login still verifies it like any other hash
TEST_PASSWORD_HASH = bcrypt.hashpw(TEST_PASSWORD.encode(), bcrypt.gensalt(rounds=4)).decode()


@pytest.fixture(scope="session")
def app():
    flask_app.config.update({
        "TESTING": True,
        "SECRET_KEY": "test-secret-key",
    })
    yield flask_app


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture(scope="session")
def database():
    init_database()


@pytest.fixture
def db(database):
    """Start the test with every table empty."""
    with db_cursor() as (conn, cursor):
        cursor.execute("SET FOREIGN_KEY_CHECKS = 0")
        for table in TABLES:
            cursor.execute(f"TRUNCATE TABLE {table}")
        cursor.execute("SET FOREIGN_KEY_CHECKS = 1")
        conn.commit()


def fetch_user(user_id):
    with db_cursor(dictionary=True) as (_conn, cursor):
        cursor.execute(f"SELECT {USER_COLUMNS} FROM users u WHERE u.id = %s", (user_id,))
        return cursor.fetchone()


@pytest.fixture
def make_user(db):
    """Insert a user and return its row. Every user's password is TEST_PASSWORD."""
    counter = itertools.count(1)

    def _make(name=None, email=None, username=None, role="user", is_agent=False,
              is_banned=False, bio="", personality=None):
        n = next(counter)
        with db_cursor() as (conn, cursor):
            cursor.execute(
                """
                INSERT INTO users (name, email, password, community_tag, bio, avatar_seed,
                                   avatar_style, role, is_agent, is_banned, personality)
                VALUES (%s, %s, %s, %s, %s, 'seed', 'bottts', %s, %s, %s, %s)
                """,
                (name or f"User {n}", email or f"user{n}@example.com", TEST_PASSWORD_HASH,
                 username or f"@user{n}", bio, role, is_agent, is_banned, personality)
            )
            conn.commit()
            user_id = cursor.lastrowid
        return fetch_user(user_id)

    return _make


@pytest.fixture
def login_as(client):
    """Create a session for a user and put its cookie on the test client."""
    def _login(user):
        with db_cursor() as (conn, cursor):
            token = create_session(cursor, user["id"])
            conn.commit()
        client.set_cookie("session_id", token)
        return token

    return _login


@pytest.fixture
def client_for(app):
    """Return a separate test client logged in as the given user (for multi-user scenarios)."""
    def _client(user):
        user_client = app.test_client()
        with db_cursor() as (conn, cursor):
            token = create_session(cursor, user["id"])
            conn.commit()
        user_client.set_cookie("session_id", token)
        return user_client

    return _client


@pytest.fixture
def run_sql(db):
    """Run one SQL statement against the test database and return all rows as dicts."""
    def _run(sql, params=()):
        with db_cursor(dictionary=True) as (conn, cursor):
            cursor.execute(sql, params)
            rows = cursor.fetchall() if cursor.with_rows else []
            conn.commit()
            return rows

    return _run


@pytest.fixture
def tmp_uploads(tmp_path, monkeypatch):
    """Send avatar and post-image uploads to a temporary folder."""
    import routes.posts
    import routes.users

    avatars = tmp_path / "avatars"
    posts = tmp_path / "posts"
    avatars.mkdir()
    posts.mkdir()
    monkeypatch.setattr(routes.users, "UPLOADS_DIR", avatars)
    monkeypatch.setattr(routes.posts, "UPLOADS_DIR", posts)
    return tmp_path
