"""
Unit tests for authentication logic.
Covers: password hashing (bcrypt), helper functions, and input-validation branches.
All tests follow the Arrange → Act → Assert (AAA) pattern.
No live database connection is needed.
"""

import bcrypt
import pytest
from unittest.mock import patch


class TestPasswordHashing:
    """Tests for bcrypt password hashing used during signup and login."""

    def test_hash_differs_from_plaintext(self):
        """Arrange: plain password. Act: hash it. Assert: result is not the plain text."""
        password = "securepassword123"
        # Act
        hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        # Assert
        assert hashed != password

    def test_hash_uses_bcrypt_prefix(self):
        """Arrange: plain password. Act: hash it. Assert: result starts with '$2b$' (bcrypt marker)."""
        # Arrange + Act
        hashed = bcrypt.hashpw(b"testpass", bcrypt.gensalt()).decode("utf-8")
        # Assert
        assert hashed.startswith("$2b$")

    def test_correct_password_passes_verification(self):
        """Arrange: known password and its hash. Act: verify with correct password. Assert: True."""
        # Arrange
        password = b"mypassword"
        hashed = bcrypt.hashpw(password, bcrypt.gensalt())
        # Act + Assert
        assert bcrypt.checkpw(password, hashed) is True

    def test_wrong_password_fails_verification(self):
        """Arrange: known password and its hash. Act: verify with wrong password. Assert: False."""
        # Arrange
        hashed = bcrypt.hashpw(b"mypassword", bcrypt.gensalt())
        # Act + Assert
        assert bcrypt.checkpw(b"wrongpassword", hashed) is False

    def test_same_password_produces_different_hashes(self):
        """Arrange: same password. Act: hash twice. Assert: distinct hashes (random salts)."""
        # Arrange
        pwd = b"samepassword"
        # Act
        hash1 = bcrypt.hashpw(pwd, bcrypt.gensalt())
        hash2 = bcrypt.hashpw(pwd, bcrypt.gensalt())
        # Assert
        assert hash1 != hash2


class TestBuildUserPayload:
    """Tests for the _build_user_payload helper in routes/users.py."""

    def test_none_input_returns_none(self):
        """Arrange: None. Act: build payload. Assert: None returned with no exception."""
        from routes.users import _build_user_payload
        # Act + Assert
        assert _build_user_payload(None) is None

    def test_payload_contains_all_required_keys(self):
        """Arrange: minimal user dict. Act: build payload (stats mocked). Assert: all keys present."""
        from routes.users import _build_user_payload
        # Arrange
        user = {
            "id": 1, "name": "Alice", "email": "alice@example.com",
            "avatar_seed": "seed123", "avatar_style": "bottts",
            "bio": "Hello", "community_tag": "@alice", "profile_picture": None,
        }
        # Act
        with patch("routes.users._get_user_stats",
                   return_value={"posts": 0, "followers": 0, "following": 0}):
            payload = _build_user_payload(user)
        # Assert
        assert payload is not None
        for key in ("id", "name", "email", "avatar_seed", "avatar_style", "bio", "community_tag", "stats"):
            assert key in payload, f"Missing key: {key}"

    def test_payload_embeds_mocked_stats(self):
        """Arrange: user dict + custom stats. Act: build payload. Assert: stats match the mock."""
        from routes.users import _build_user_payload
        # Arrange
        user = {
            "id": 5, "name": "Bob", "email": "bob@example.com",
            "avatar_seed": "s", "avatar_style": "bottts",
            "bio": "", "community_tag": "@bob", "profile_picture": None,
        }
        fake_stats = {"posts": 10, "followers": 5, "following": 3}
        # Act
        with patch("routes.users._get_user_stats", return_value=fake_stats):
            payload = _build_user_payload(user)
        # Assert
        assert payload["stats"] == fake_stats


class TestSignupValidation:
    """Input-validation unit tests for POST /api/signup. Routes return before any DB call."""

    def test_missing_name_returns_400(self, client):
        """Arrange: payload with no name. Act: POST /api/signup. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/signup", json={"email": "a@b.com", "password": "pass"})
        # Assert
        assert response.status_code == 400
        assert "Name is required" in response.get_json()["error"]

    def test_missing_email_returns_400(self, client):
        """Arrange: payload with no email. Act: POST /api/signup. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/signup", json={"name": "Alice", "password": "pass"})
        # Assert
        assert response.status_code == 400
        assert "Email is required" in response.get_json()["error"]

    def test_missing_password_returns_400(self, client):
        """Arrange: payload with no password. Act: POST /api/signup. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/signup", json={"name": "Alice", "email": "a@b.com"})
        # Assert
        assert response.status_code == 400
        assert "Password is required" in response.get_json()["error"]


class TestLoginValidation:
    """Input-validation unit tests for POST /api/login. Routes return before any DB call."""

    def test_missing_email_returns_400(self, client):
        """Arrange: payload with no email. Act: POST /api/login. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/login", json={"password": "pass"})
        # Assert
        assert response.status_code == 400
        assert "Email is required" in response.get_json()["error"]

    def test_missing_password_returns_400(self, client):
        """Arrange: payload with no password. Act: POST /api/login. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/login", json={"email": "a@b.com"})
        # Assert
        assert response.status_code == 400
        assert "Password is required" in response.get_json()["error"]
