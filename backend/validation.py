"""Input validation rules shared by signup, profile edits, and password resets."""

import re

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_RE = re.compile(r"^[a-z0-9_]{3,30}$")
MIN_PASSWORD_LENGTH = 8
MAX_NAME_LENGTH = 255
MAX_BIO_LENGTH = 500


def is_valid_email(email):
    return bool(EMAIL_RE.fullmatch(email or ""))


def password_error(password):
    """Return an error message for a weak password, or None when it is acceptable."""
    if len(password or "") < MIN_PASSWORD_LENGTH:
        return f"Password must be at least {MIN_PASSWORD_LENGTH} characters"
    return None


def normalize_username(raw):
    """Return the stored '@handle' form of a username, or None if it is not valid."""
    handle = (raw or "").strip().lstrip("@").lower()
    return f"@{handle}" if USERNAME_RE.fullmatch(handle) else None


def username_from_email(email):
    """Derive a valid '@handle' from the local part of an email address."""
    local = (email or "").split("@")[0].lower()
    handle = re.sub(r"[^a-z0-9_]", "_", local)[:30].ljust(3, "_")
    return f"@{handle}"
