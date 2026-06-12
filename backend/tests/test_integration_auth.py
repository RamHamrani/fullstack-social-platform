"""
Integration tests for authentication endpoints.
Uses Flask test client with a mocked database connection — no live MySQL required.
Each test exercises the full HTTP request → route handler → response cycle.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import bcrypt
import pytest
from unittest.mock import patch, MagicMock


# ── Helpers ───────────────────────────────────────────────────────────────────

def _cursor(fetchone_result=None, rowcount=1):
    """Build a minimal mock cursor."""
    c = MagicMock()
    c.fetchone.return_value = fetchone_result
    c.rowcount = rowcount
    return c


def _conn(cursor):
    """Build a minimal mock DB connection backed by *cursor*."""
    conn = MagicMock()
    conn.cursor.return_value = cursor
    conn.is_connected.return_value = True
    return conn


# ── Signup ────────────────────────────────────────────────────────────────────

class TestSignupIntegration:
    """Integration tests for POST /api/signup."""

    def test_valid_signup_returns_201(self, client):
        """Arrange: valid payload + DB accepts insert. Act: POST. Assert: 201 created."""
        # Arrange
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(_cursor())
            # Act
            response = client.post(
                "/api/signup",
                json={"name": "Alice", "email": "alice@test.com", "password": "secret"},
            )
        # Assert
        assert response.status_code == 201
        assert response.get_json()["message"] == "User created successfully"

    def test_duplicate_email_returns_409(self, client):
        """Arrange: DB raises integrity error on duplicate email. Act: POST. Assert: 409 conflict."""
        from mysql.connector import Error
        # Arrange
        cur = _cursor()
        cur.execute.side_effect = Error("Duplicate entry 'alice@test.com'", errno=1062)
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(cur)
            # Act
            response = client.post(
                "/api/signup",
                json={"name": "Alice", "email": "alice@test.com", "password": "secret"},
            )
        # Assert
        assert response.status_code == 409
        assert "Email already exists" in response.get_json()["error"]

    def test_community_tag_auto_generated_when_absent(self, client):
        """Arrange: payload without community_tag. Act: POST. Assert: 201 (tag derived from email)."""
        # Arrange
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(_cursor())
            # Act
            response = client.post(
                "/api/signup",
                json={"name": "Bob", "email": "bob@example.com", "password": "pass"},
            )
        # Assert — route auto-generates tag; still succeeds
        assert response.status_code == 201

    def test_unexpected_db_error_returns_500(self, client):
        """Arrange: DB raises a non-duplicate error. Act: POST. Assert: 500 internal error."""
        from mysql.connector import Error
        # Arrange
        cur = _cursor()
        cur.execute.side_effect = Error("Connection lost", errno=2013)
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(cur)
            # Act
            response = client.post(
                "/api/signup",
                json={"name": "Alice", "email": "alice@test.com", "password": "secret"},
            )
        # Assert
        assert response.status_code == 500


# ── Login ─────────────────────────────────────────────────────────────────────

class TestLoginIntegration:
    """Integration tests for POST /api/login."""

    def test_valid_credentials_return_200_and_session_cookie(self, client):
        """Arrange: correct credentials + DB row present. Act: POST. Assert: 200 + Set-Cookie."""
        # Arrange
        hashed = bcrypt.hashpw(b"secret", bcrypt.gensalt()).decode("utf-8")
        db_row = {
            "id": 1, "name": "Alice", "email": "alice@test.com", "password": hashed,
            "avatar_seed": "s", "avatar_style": "bottts",
            "bio": "", "community_tag": "@alice", "profile_picture": None,
        }
        with patch("routes.users.open_connection") as mock_open, \
             patch("routes.users._get_user_stats",
                   return_value={"posts": 0, "followers": 0, "following": 0}):
            mock_open.return_value = _conn(_cursor(fetchone_result=db_row))
            # Act
            response = client.post(
                "/api/login",
                json={"email": "alice@test.com", "password": "secret"},
            )
        # Assert
        assert response.status_code == 200
        data = response.get_json()
        assert data["message"] == "Login successful"
        assert "user" in data
        assert "session_id" in response.headers.get("Set-Cookie", "")

    def test_wrong_password_returns_401(self, client):
        """Arrange: correct email but wrong password. Act: POST. Assert: 401 unauthorized."""
        # Arrange
        hashed = bcrypt.hashpw(b"correctpass", bcrypt.gensalt()).decode("utf-8")
        db_row = {
            "id": 1, "name": "Alice", "email": "alice@test.com", "password": hashed,
            "avatar_seed": "s", "avatar_style": "bottts",
            "bio": "", "community_tag": "@alice", "profile_picture": None,
        }
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(_cursor(fetchone_result=db_row))
            # Act
            response = client.post(
                "/api/login",
                json={"email": "alice@test.com", "password": "wrongpass"},
            )
        # Assert
        assert response.status_code == 401
        assert "Invalid email or password" in response.get_json()["error"]

    def test_unknown_email_returns_401(self, client):
        """Arrange: email not in DB (fetchone → None). Act: POST. Assert: 401 unauthorized."""
        # Arrange
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(_cursor(fetchone_result=None))
            # Act
            response = client.post(
                "/api/login",
                json={"email": "ghost@test.com", "password": "anything"},
            )
        # Assert
        assert response.status_code == 401

    def test_db_error_during_login_returns_500(self, client):
        """Arrange: DB raises error on SELECT. Act: POST /api/login. Assert: 500."""
        from mysql.connector import Error
        # Arrange
        cur = _cursor()
        cur.execute.side_effect = Error("Timeout", errno=2013)
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(cur)
            # Act
            response = client.post(
                "/api/login",
                json={"email": "alice@test.com", "password": "secret"},
            )
        # Assert
        assert response.status_code == 500


# ── Logout ────────────────────────────────────────────────────────────────────

class TestLogoutIntegration:
    """Integration tests for POST /api/logout."""

    def test_logout_without_cookie_returns_400(self, client):
        """Arrange: no session cookie sent. Act: POST /api/logout. Assert: 400 bad request."""
        # Act
        response = client.post("/api/logout")
        # Assert
        assert response.status_code == 400
        assert "No session cookie" in response.get_json()["error"]

    def test_db_error_during_logout_returns_500(self, client):
        """Arrange: session cookie present but DB raises error on DELETE. Assert: 500."""
        from mysql.connector import Error
        # Arrange
        cur = _cursor()
        cur.execute.side_effect = Error("Timeout", errno=2013)
        client.set_cookie('session_id', 'abc123def456')
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(cur)
            # Act
            response = client.post("/api/logout")
        # Assert
        assert response.status_code == 500

    def test_logout_with_valid_session_returns_200(self, client):
        """Arrange: session_id cookie present + DB delete succeeds. Act: POST. Assert: 200."""
        # Arrange — add cookie to the test client's cookie jar before the request
        client.set_cookie('session_id', 'abc123def456')
        with patch("routes.users.open_connection") as mock_open:
            mock_open.return_value = _conn(_cursor())
            # Act
            response = client.post("/api/logout")
        # Assert
        assert response.status_code == 200
        assert response.get_json()["message"] == "Logout successful"
