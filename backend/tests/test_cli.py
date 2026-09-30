"""
Tests for the Flask CLI commands.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""


class TestCli:
    """`flask init-db` and `flask make-admin`."""

    def test_init_db(self, app, db):
        """Arrange: CLI runner. Act: init-db. Assert: success message."""
        # Act
        result = app.test_cli_runner().invoke(args=["init-db"])
        # Assert
        assert result.exit_code == 0
        assert "Database ready." in result.output

    def test_make_admin_promotes_by_email(self, app, make_user, run_sql):
        """Arrange: regular user. Act: make-admin with their email (any case). Assert: role is admin."""
        # Arrange
        user = make_user(email="mod@example.com")
        # Act
        result = app.test_cli_runner().invoke(args=["make-admin", "MOD@example.com"])
        # Assert
        assert result.exit_code == 0
        assert run_sql("SELECT role FROM users WHERE id = %s", (user["id"],))[0]["role"] == "admin"

    def test_make_admin_unknown_email_fails(self, app, db):
        """Arrange: empty DB. Act: make-admin. Assert: non-zero exit with a message."""
        # Act
        result = app.test_cli_runner().invoke(args=["make-admin", "ghost@example.com"])
        # Assert
        assert result.exit_code != 0
        assert "No user with email ghost@example.com" in result.output
