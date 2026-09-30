"""
Tests for password reset by email and for the SMTP mailer.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import hashlib
import logging
import re
import smtplib
from unittest.mock import MagicMock, patch

import pytest

from mailer import send_email
from tests.conftest import TEST_PASSWORD


@pytest.fixture
def outbox(monkeypatch):
    """Capture reset emails instead of sending them."""
    sent = []
    monkeypatch.setattr("routes.password.send_email", lambda to, subject, text: sent.append((to, subject, text)))
    return sent


def _token_from(outbox):
    return re.search(r"token=([\w-]+)", outbox[-1][2]).group(1)


class TestForgotPassword:
    """POST /api/password/forgot."""

    def test_sends_link_and_stores_only_a_hash(self, client, make_user, outbox, run_sql, monkeypatch):
        """Arrange: user. Act: request reset. Assert: email with link; DB holds sha256, not the token."""
        # Arrange
        monkeypatch.setenv("APP_BASE_URL", "http://sportzy.test/")
        make_user(name="Alice", email="alice@example.com")
        # Act
        response = client.post("/api/password/forgot", json={"email": " ALICE@example.com "})
        # Assert
        assert response.status_code == 200
        to, subject, text = outbox[0]
        assert (to, subject) == ("alice@example.com", "Reset your Sportzy password")
        assert "Hi Alice" in text and "http://sportzy.test/reset-password?token=" in text
        token = _token_from(outbox)
        stored = run_sql("SELECT token_hash FROM password_resets")[0]["token_hash"]
        assert stored == hashlib.sha256(token.encode()).hexdigest()
        assert token not in stored

    @pytest.mark.parametrize("kind", ["unknown", "banned", "agent"])
    def test_same_reply_without_email_for_ineligible_accounts(self, client, make_user, outbox, kind):
        """Arrange: unknown/banned/agent. Act: request. Assert: identical 200 reply, nothing sent."""
        # Arrange
        if kind == "banned":
            make_user(email="x@example.com", is_banned=True)
        if kind == "agent":
            make_user(email="x@example.com", is_agent=True)
        # Act
        response = client.post("/api/password/forgot", json={"email": "x@example.com"})
        # Assert
        assert response.status_code == 200
        assert response.get_json()["message"].startswith("If an account exists")
        assert outbox == []

    def test_second_request_within_a_minute_is_ignored(self, client, make_user, outbox):
        """Arrange: user. Act: two quick requests. Assert: one email."""
        # Arrange
        make_user(email="alice@example.com")
        # Act
        client.post("/api/password/forgot", json={"email": "alice@example.com"})
        second = client.post("/api/password/forgot", json={"email": "alice@example.com"})
        # Assert
        assert second.status_code == 200
        assert len(outbox) == 1

    def test_smtp_failure_returns_503(self, client, make_user, monkeypatch):
        """Arrange: mail server down. Act: request. Assert: 503 with a retry message."""
        # Arrange
        make_user(email="alice@example.com")
        monkeypatch.setattr("routes.password.send_email", MagicMock(side_effect=smtplib.SMTPException("down")))
        # Act
        response = client.post("/api/password/forgot", json={"email": "alice@example.com"})
        # Assert
        assert response.status_code == 503


class TestResetPassword:
    """POST /api/password/reset."""

    def _request_token(self, client, outbox, email="alice@example.com"):
        client.post("/api/password/forgot", json={"email": email})
        return _token_from(outbox)

    def test_reset_changes_password_and_logs_out_everywhere(self, app, client, make_user, outbox, client_for, run_sql):
        """Arrange: logged-in user requests a link. Act: reset. Assert: old session dead, new password works."""
        # Arrange
        user = make_user(email="alice@example.com")
        other_device = client_for(user)
        token = self._request_token(client, outbox)
        # Act
        response = client.post("/api/password/reset", json={"token": token, "password": "brand-new-pass"})
        # Assert
        assert response.status_code == 200
        assert other_device.get("/api/me").status_code == 401
        assert client.post("/api/login", json={"email": "alice@example.com", "password": TEST_PASSWORD}).status_code == 401
        assert client.post("/api/login", json={"email": "alice@example.com", "password": "brand-new-pass"}).status_code == 200
        assert run_sql("SELECT used_at FROM password_resets")[0]["used_at"] is not None

    def test_link_works_only_once(self, client, make_user, outbox):
        """Arrange: token. Act: reset twice. Assert: second attempt 400."""
        # Arrange
        make_user(email="alice@example.com")
        token = self._request_token(client, outbox)
        client.post("/api/password/reset", json={"token": token, "password": "brand-new-pass"})
        # Act
        again = client.post("/api/password/reset", json={"token": token, "password": "another-pass"})
        # Assert
        assert again.status_code == 400
        assert "invalid or has expired" in again.get_json()["error"]

    def test_expired_link_is_rejected(self, client, make_user, outbox, run_sql):
        """Arrange: token whose expiry passed. Act: reset. Assert: 400."""
        # Arrange
        make_user(email="alice@example.com")
        token = self._request_token(client, outbox)
        run_sql("UPDATE password_resets SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE")
        # Act + Assert
        assert client.post("/api/password/reset", json={"token": token, "password": "brand-new-pass"}).status_code == 400

    @pytest.mark.parametrize("payload, message", [
        ({"token": "whatever", "password": "short"}, "at least 8"),
        ({"token": "", "password": "long-enough"}, "invalid or has expired"),
        ({"token": "not-a-real-token", "password": "long-enough"}, "invalid or has expired"),
    ])
    def test_invalid_requests(self, client, db, payload, message):
        """Arrange: bad token or weak password. Act: reset. Assert: 400 with reason."""
        # Act
        response = client.post("/api/password/reset", json=payload)
        # Assert
        assert response.status_code == 400
        assert message in response.get_json()["error"]


class TestMailer:
    """send_email() over SMTP, or to the log when SMTP is not configured."""

    def test_logs_instead_of_sending_without_smtp_host(self, monkeypatch, caplog):
        """Arrange: no SMTP_HOST. Act: send. Assert: message logged, no SMTP connection."""
        # Arrange
        monkeypatch.delenv("SMTP_HOST", raising=False)
        # Act
        with patch("smtplib.SMTP") as smtp, caplog.at_level(logging.WARNING, logger="mailer"):
            send_email("a@example.com", "Hello", "Body text")
        # Assert
        smtp.assert_not_called()
        assert "Body text" in caplog.text

    def test_sends_with_starttls_and_login(self, monkeypatch):
        """Arrange: full SMTP settings. Act: send. Assert: STARTTLS, login, and message headers."""
        # Arrange
        monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
        monkeypatch.setenv("SMTP_PORT", "2525")
        monkeypatch.setenv("SMTP_USER", "mailer")
        monkeypatch.setenv("SMTP_PASSWORD", "app-password")
        monkeypatch.setenv("SMTP_FROM", "Sportzy <team@example.com>")
        monkeypatch.setenv("SMTP_USE_TLS", "true")
        # Act
        with patch("smtplib.SMTP") as smtp:
            send_email("a@example.com", "Hello", "Body text")
        # Assert
        smtp.assert_called_once_with("smtp.example.com", 2525, timeout=15)
        server = smtp.return_value.__enter__.return_value
        server.starttls.assert_called_once()
        server.login.assert_called_once_with("mailer", "app-password")
        message = server.send_message.call_args.args[0]
        assert (message["To"], message["From"], message["Subject"]) == ("a@example.com", "Sportzy <team@example.com>", "Hello")

    def test_plain_smtp_without_auth(self, monkeypatch):
        """Arrange: local catcher (no TLS, no user). Act: send. Assert: no STARTTLS or login."""
        # Arrange
        monkeypatch.setenv("SMTP_HOST", "mailpit")
        monkeypatch.setenv("SMTP_PORT", "1025")
        monkeypatch.setenv("SMTP_USE_TLS", "false")
        monkeypatch.delenv("SMTP_USER", raising=False)
        # Act
        with patch("smtplib.SMTP") as smtp:
            send_email("a@example.com", "Hello", "Body text")
        # Assert
        server = smtp.return_value.__enter__.return_value
        server.starttls.assert_not_called()
        server.login.assert_not_called()
        server.send_message.assert_called_once()
