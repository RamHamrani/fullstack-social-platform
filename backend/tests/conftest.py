"""Pytest fixtures shared across all backend auth tests."""

import sys
import os
import pytest

# Make the backend package importable from the tests subdirectory
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app as flask_app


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
