"""Shared test setup."""

import pytest

from app.services import email_service


@pytest.fixture(autouse=True)
def no_real_email(monkeypatch):
    """Tests must never send email, whatever SMTP settings the local .env has."""
    sent = []
    monkeypatch.setattr(email_service, "send_email", lambda to, subject, text, html_body: sent.append((to, subject)))
    return sent
