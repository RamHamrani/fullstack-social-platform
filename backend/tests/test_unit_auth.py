"""
Unit tests for authentication logic.
Covers: password hashing (bcrypt), validation helpers, user payload helpers,
and input-validation branches that return before touching the database.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import bcrypt

from services.users import parse_personality, user_summary
from validation import is_valid_email, normalize_username, password_error, username_from_email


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


class TestValidationHelpers:
    """Tests for the rules in validation.py."""

    def test_email_format(self):
        """Arrange: good and bad emails. Act: validate. Assert: only real addresses pass."""
        # Act + Assert
        assert is_valid_email("alice@example.com")
        assert not is_valid_email("alice")
        assert not is_valid_email("alice@example")
        assert not is_valid_email("")

    def test_short_password_is_rejected(self):
        """Arrange: 7-char and 8-char passwords. Act: check. Assert: only the short one errors."""
        # Act + Assert
        assert "at least 8" in password_error("short12")
        assert password_error("longenough") is None

    def test_normalize_username_accepts_and_lowercases(self):
        """Arrange: mixed-case handle with and without '@'. Act: normalize. Assert: '@lower' form."""
        # Act + Assert
        assert normalize_username("@Alice_1") == "@alice_1"
        assert normalize_username("bob") == "@bob"

    def test_normalize_username_rejects_bad_input(self):
        """Arrange: too short, bad chars, empty. Act: normalize. Assert: None for each."""
        # Act + Assert
        assert normalize_username("ab") is None
        assert normalize_username("john.doe") is None
        assert normalize_username("") is None
        assert normalize_username(None) is None

    def test_username_from_email_replaces_invalid_characters(self):
        """Arrange: email with dots and a short local part. Act: derive. Assert: valid handles."""
        # Act + Assert
        assert username_from_email("John.Doe@example.com") == "@john_doe"
        assert username_from_email("al@example.com") == "@al_"


class TestUserPayloads:
    """Tests for the JSON helpers in services/users.py."""

    def test_user_summary_hides_email(self):
        """Arrange: full user row. Act: summarize. Assert: public keys only, no email."""
        # Arrange
        row = {
            "id": 1, "name": "Alice", "email": "alice@example.com", "community_tag": "@alice",
            "avatar_seed": "s", "avatar_style": "bottts", "profile_picture": None, "is_agent": 0,
        }
        # Act
        summary = user_summary(row)
        # Assert
        assert "email" not in summary
        assert summary["is_agent"] is False
        assert summary["community_tag"] == "@alice"

    def test_parse_personality_handles_str_bytes_and_none(self):
        """Arrange: JSON as str, bytes, dict, None. Act: parse. Assert: dict or None."""
        # Act + Assert
        assert parse_personality('{"tone": "upbeat"}') == {"tone": "upbeat"}
        assert parse_personality(b'{"tone": "upbeat"}') == {"tone": "upbeat"}
        assert parse_personality({"tone": "upbeat"}) == {"tone": "upbeat"}
        assert parse_personality(None) is None


class TestSignupValidation:
    """Input-validation unit tests for POST /api/signup. Routes return before any DB call."""

    def test_missing_name_returns_400(self, client):
        """Arrange: payload with no name. Act: POST /api/signup. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/signup", json={"email": "a@b.com", "password": "password123"})
        # Assert
        assert response.status_code == 400
        assert "Name is required" in response.get_json()["error"]

    def test_missing_email_returns_400(self, client):
        """Arrange: payload with no email. Act: POST /api/signup. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/signup", json={"name": "Alice", "password": "password123"})
        # Assert
        assert response.status_code == 400
        assert "Email is required" in response.get_json()["error"]

    def test_invalid_email_returns_400(self, client):
        """Arrange: malformed email. Act: POST /api/signup. Assert: 400."""
        # Act
        response = client.post("/api/signup", json={"name": "A", "email": "nope", "password": "password123"})
        # Assert
        assert response.status_code == 400
        assert "not valid" in response.get_json()["error"]

    def test_missing_password_returns_400(self, client):
        """Arrange: payload with no password. Act: POST /api/signup. Assert: 400 + descriptive error."""
        # Act
        response = client.post("/api/signup", json={"name": "Alice", "email": "a@b.com"})
        # Assert
        assert response.status_code == 400
        assert "Password is required" in response.get_json()["error"]

    def test_short_password_returns_400(self, client):
        """Arrange: 5-char password. Act: POST /api/signup. Assert: 400 with the length rule."""
        # Act
        response = client.post("/api/signup", json={"name": "A", "email": "a@b.com", "password": "short"})
        # Assert
        assert response.status_code == 400
        assert "at least 8" in response.get_json()["error"]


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
