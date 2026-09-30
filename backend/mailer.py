"""Outgoing email over standard SMTP.

Configure with SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, and SMTP_USE_TLS.
When SMTP_HOST is empty (local development) the message is written to the log instead.
"""

import logging
import os
import smtplib
from email.message import EmailMessage

logger = logging.getLogger(__name__)

DEFAULT_SENDER = "Sportzy <no-reply@sportzy.local>"


def send_email(to, subject, text):
    """Send a plain-text email, or log it when no SMTP server is configured."""
    host = os.getenv("SMTP_HOST", "").strip()
    sender = os.getenv("SMTP_FROM", DEFAULT_SENDER)

    if not host:
        logger.warning("SMTP_HOST is not set; email not sent.\nTo: %s\nSubject: %s\n\n%s", to, subject, text)
        return

    message = EmailMessage()
    message["From"] = sender
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)

    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "")
    with smtplib.SMTP(host, port, timeout=15) as server:
        if os.getenv("SMTP_USE_TLS", "true").lower() == "true":
            server.starttls()
        if user:
            server.login(user, os.getenv("SMTP_PASSWORD", ""))
        server.send_message(message)
