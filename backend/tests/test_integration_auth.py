"""
Integration tests for authentication endpoints against the MySQL test database.
Each test exercises the full HTTP request → route handler → database → response cycle.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

from unittest.mock import patch

from mysql.connector import Error

from tests.conftest import TEST_PASSWORD


class TestSignupIntegration:
    """Integration tests for POST /api/signup."""

    def test_valid_signup_returns_201_and_hashes_password(self, client, run_sql):
        """Arrange: valid payload. Act: POST. Assert: 201 and the stored password is a bcrypt hash."""
        # Act
        response = client.post(
            "/api/signup",
            json={"name": "Alice", "email": "Alice@Test.com", "password": "secret123"},
        )
        # Assert
        assert response.status_code == 201
        assert response.get_json()["message"] == "User created successfully"
        row = run_sql("SELECT email, password FROM users")[0]
        assert row["email"] == "alice@test.com"
        assert row["password"].startswith("$2b$")

    def test_duplicate_email_returns_409(self, client, make_user):
        """Arrange: existing user with the email. Act: POST. Assert: 409 conflict."""
        # Arrange
        make_user(email="alice@test.com")
        # Act
        response = client.post(
            "/api/signup",
            json={"name": "Alice", "email": "alice@test.com", "password": "secret123"},
        )
        # Assert
        assert response.status_code == 409
        assert "Email already exists" in response.get_json()["error"]

    def test_username_derived_from_email_when_absent(self, client, run_sql):
        """Arrange: no community_tag. Act: POST twice with same local part. Assert: unique handles."""
        # Act
        client.post("/api/signup", json={"name": "A", "email": "john.doe@a.com", "password": "secret123"})
        client.post("/api/signup", json={"name": "B", "email": "john.doe@b.com", "password": "secret123"})
        # Assert
        tags = [row["community_tag"] for row in run_sql("SELECT community_tag FROM users ORDER BY id")]
        assert tags == ["@john_doe", "@john_doe2"]

    def test_taken_username_returns_409(self, client, make_user):
        """Arrange: user owns @alice. Act: sign up requesting @alice. Assert: 409."""
        # Arrange
        make_user(username="@alice")
        # Act
        response = client.post(
            "/api/signup",
            json={"name": "A", "email": "new@test.com", "password": "secret123", "community_tag": "Alice"},
        )
        # Assert
        assert response.status_code == 409
        assert "Username already taken" in response.get_json()["error"]

    def test_invalid_username_returns_400(self, client, db):
        """Arrange: handle with a dot. Act: POST. Assert: 400 with the username rule."""
        # Act
        response = client.post(
            "/api/signup",
            json={"name": "A", "email": "a@test.com", "password": "secret123", "community_tag": "a.b"},
        )
        # Assert
        assert response.status_code == 400
        assert "Username must be" in response.get_json()["error"]

    def test_unexpected_db_error_returns_500(self, client, db):
        """Arrange: the database connection fails. Act: POST. Assert: generic 500, no SQL leaked."""
        # Arrange
        with patch("db.open_connection", side_effect=Error("Connection lost", errno=2013)):
            # Act
            response = client.post(
                "/api/signup",
                json={"name": "Alice", "email": "alice@test.com", "password": "secret123"},
            )
        # Assert
        assert response.status_code == 500
        assert response.get_json()["error"] == "Database error"


class TestLoginIntegration:
    """Integration tests for POST /api/login."""

    def test_valid_credentials_return_200_and_session_cookie(self, client, make_user):
        """Arrange: existing user. Act: POST correct credentials. Assert: 200, cookie, private payload."""
        # Arrange
        user = make_user(email="alice@test.com")
        # Act
        response = client.post("/api/login", json={"email": "ALICE@test.com", "password": TEST_PASSWORD})
        # Assert
        assert response.status_code == 200
        data = response.get_json()
        assert data["message"] == "Login successful"
        assert data["user"]["id"] == user["id"]
        assert data["user"]["email"] == "alice@test.com"
        assert data["user"]["role"] == "user"
        assert data["user"]["stats"] == {"posts": 0, "followers": 0, "following": 0}
        cookie = response.headers.get("Set-Cookie", "")
        assert "session_id=" in cookie and "HttpOnly" in cookie

    def test_wrong_password_returns_401(self, client, make_user):
        """Arrange: existing user. Act: POST wrong password. Assert: 401 unauthorized."""
        # Arrange
        make_user(email="alice@test.com")
        # Act
        response = client.post("/api/login", json={"email": "alice@test.com", "password": "wrongpass"})
        # Assert
        assert response.status_code == 401
        assert "Invalid email or password" in response.get_json()["error"]

    def test_unknown_email_returns_401(self, client, db):
        """Arrange: empty database. Act: POST. Assert: 401 unauthorized."""
        # Act
        response = client.post("/api/login", json={"email": "ghost@test.com", "password": "anything"})
        # Assert
        assert response.status_code == 401

    def test_banned_user_returns_403(self, client, make_user):
        """Arrange: banned user. Act: POST correct credentials. Assert: 403 suspended."""
        # Arrange
        make_user(email="bad@test.com", is_banned=True)
        # Act
        response = client.post("/api/login", json={"email": "bad@test.com", "password": TEST_PASSWORD})
        # Assert
        assert response.status_code == 403
        assert response.get_json()["error"] == "Account suspended"

    def test_two_logins_keep_two_valid_sessions(self, app, make_user):
        """Arrange: one user, two browsers. Act: log in on both. Assert: both sessions still work."""
        # Arrange
        make_user(email="alice@test.com")
        first, second = app.test_client(), app.test_client()
        # Act
        first.post("/api/login", json={"email": "alice@test.com", "password": TEST_PASSWORD})
        second.post("/api/login", json={"email": "alice@test.com", "password": TEST_PASSWORD})
        # Assert
        assert first.get("/api/me").status_code == 200
        assert second.get("/api/me").status_code == 200


class TestSessionIntegration:
    """Integration tests for GET /api/me and session expiry."""

    def test_me_returns_current_user(self, client, make_user, login_as):
        """Arrange: logged-in user. Act: GET /api/me. Assert: 200 with their email."""
        # Arrange
        user = make_user(email="alice@test.com")
        login_as(user)
        # Act
        response = client.get("/api/me")
        # Assert
        assert response.status_code == 200
        assert response.get_json()["email"] == "alice@test.com"

    def test_me_without_cookie_returns_401(self, client, db):
        """Arrange: no cookie. Act: GET /api/me. Assert: 401."""
        # Act + Assert
        assert client.get("/api/me").status_code == 401

    def test_expired_session_returns_401(self, client, make_user, login_as, run_sql):
        """Arrange: session whose expiry is in the past. Act: GET /api/me. Assert: 401."""
        # Arrange
        token = login_as(make_user())
        run_sql("UPDATE sessions SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE session_id = %s", (token,))
        # Act + Assert
        assert client.get("/api/me").status_code == 401

    def test_banned_user_session_stops_working(self, client, make_user, login_as, run_sql):
        """Arrange: logged-in user who is then banned. Act: GET /api/me. Assert: 401."""
        # Arrange
        user = make_user()
        login_as(user)
        run_sql("UPDATE users SET is_banned = TRUE WHERE id = %s", (user["id"],))
        # Act + Assert
        assert client.get("/api/me").status_code == 401


class TestLogoutIntegration:
    """Integration tests for POST /api/logout."""

    def test_logout_without_cookie_returns_400(self, client):
        """Arrange: no session cookie sent. Act: POST /api/logout. Assert: 400 bad request."""
        # Act
        response = client.post("/api/logout")
        # Assert
        assert response.status_code == 400
        assert "No session cookie" in response.get_json()["error"]

    def test_logout_deletes_the_session(self, client, make_user, login_as, run_sql):
        """Arrange: logged-in user. Act: POST /api/logout. Assert: 200 and the session row is gone."""
        # Arrange
        login_as(make_user())
        # Act
        response = client.post("/api/logout")
        # Assert
        assert response.status_code == 200
        assert response.get_json()["message"] == "Logout successful"
        assert run_sql("SELECT COUNT(*) AS n FROM sessions")[0]["n"] == 0

    def test_db_error_during_logout_returns_500(self, client, db):
        """Arrange: session cookie present but the database is down. Assert: 500."""
        # Arrange
        client.set_cookie("session_id", "abc123def456")
        with patch("db.open_connection", side_effect=Error("Timeout", errno=2013)):
            # Act
            response = client.post("/api/logout")
        # Assert
        assert response.status_code == 500
