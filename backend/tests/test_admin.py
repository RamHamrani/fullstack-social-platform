"""
Tests for the report flow and the Admin Dashboard API (reports, held comments, bans, roles).
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import pytest


@pytest.fixture
def make_post(run_sql):
    def _make(author, image_url=None):
        run_sql(
            "INSERT INTO posts (author_id, title, body, image_url) VALUES (%s, 'Post', '<p>Body</p>', %s)",
            (author["id"], image_url)
        )
        return run_sql("SELECT MAX(id) AS id FROM posts")[0]["id"]
    return _make


@pytest.fixture
def admin_client(make_user, client_for):
    admin = make_user(name="Mod", role="admin")
    admin_client = client_for(admin)
    admin_client.user = admin
    return admin_client


class TestReporting:
    """POST /api/posts/<id>/report."""

    def test_report_is_stored_once_per_user(self, make_user, make_post, client_for, run_sql):
        """Arrange: someone else's post. Act: report twice. Assert: 201 then 409, one row."""
        # Arrange
        author, reporter = make_user(), make_user()
        post_id = make_post(author)
        client = client_for(reporter)
        # Act
        first = client.post(f"/api/posts/{post_id}/report", json={"reason": " Spam "})
        second = client.post(f"/api/posts/{post_id}/report", json={"reason": "Spam again"})
        # Assert
        assert first.status_code == 201
        assert second.status_code == 409
        assert run_sql("SELECT reason, status FROM reports") == [{"reason": "Spam", "status": "open"}]

    @pytest.mark.parametrize("payload, status", [({}, 400), ({"reason": "x" * 501}, 400)])
    def test_invalid_reason(self, make_user, make_post, client_for, payload, status):
        """Arrange: post. Act: report without/with too long reason. Assert: 400."""
        # Arrange
        post_id = make_post(make_user())
        # Act + Assert
        assert client_for(make_user()).post(f"/api/posts/{post_id}/report", json=payload).status_code == status

    def test_cannot_report_own_or_missing_post(self, make_user, make_post, client_for):
        """Arrange: own post. Act: report it and a missing one. Assert: 400 and 404."""
        # Arrange
        author = make_user()
        post_id = make_post(author)
        client = client_for(author)
        # Act + Assert
        assert client.post(f"/api/posts/{post_id}/report", json={"reason": "x"}).status_code == 400
        assert client.post("/api/posts/999/report", json={"reason": "x"}).status_code == 404

    def test_requires_login(self, client, db):
        """Arrange: no session. Act: report. Assert: 401."""
        # Act + Assert
        assert client.post("/api/posts/1/report", json={"reason": "x"}).status_code == 401


class TestAdminAccess:
    """Every /api/admin route is for admins only."""

    @pytest.mark.parametrize("method, path", [
        ("get", "/api/admin/reports"),
        ("post", "/api/admin/posts/1/dismiss-reports"),
        ("delete", "/api/admin/posts/1"),
        ("get", "/api/admin/comments/pending"),
        ("post", "/api/admin/comments/1/approve"),
        ("get", "/api/admin/users"),
        ("post", "/api/admin/users/1/ban"),
        ("post", "/api/admin/users/1/unban"),
        ("post", "/api/admin/users/1/role"),
    ])
    def test_regular_users_get_403_and_visitors_401(self, client, make_user, client_for, method, path):
        """Arrange: visitor and regular user. Act: call admin route. Assert: 401 / 403."""
        # Act + Assert
        assert getattr(client, method)(path).status_code == 401
        assert getattr(client_for(make_user()), method)(path).status_code == 403


class TestReportsDashboard:
    """Reviewing reported posts."""

    def test_lists_reported_posts_grouped_and_sorted(self, admin_client, make_user, make_post, client_for):
        """Arrange: post A reported twice, post B once. Act: GET reports. Assert: A first with both reasons."""
        # Arrange
        author = make_user(name="Troll")
        post_a, post_b = make_post(author), make_post(author)
        client_for(make_user()).post(f"/api/posts/{post_b}/report", json={"reason": "Off topic"})
        client_for(make_user()).post(f"/api/posts/{post_a}/report", json={"reason": "Spam"})
        client_for(make_user()).post(f"/api/posts/{post_a}/report", json={"reason": "Abuse"})
        # Act
        reports = admin_client.get("/api/admin/reports").get_json()
        # Assert
        assert [r["post_id"] for r in reports] == [post_a, post_b]
        assert reports[0]["report_count"] == 2
        assert sorted(reports[0]["reasons"]) == ["Abuse", "Spam"]
        assert reports[0]["author"]["name"] == "Troll"

    def test_dismiss_closes_reports_but_keeps_post(self, admin_client, make_user, make_post, client_for, run_sql):
        """Arrange: reported post. Act: dismiss, dismiss again. Assert: 200 then 404; post remains."""
        # Arrange
        post_id = make_post(make_user())
        client_for(make_user()).post(f"/api/posts/{post_id}/report", json={"reason": "Meh"})
        # Act
        first = admin_client.post(f"/api/admin/posts/{post_id}/dismiss-reports")
        second = admin_client.post(f"/api/admin/posts/{post_id}/dismiss-reports")
        # Assert
        assert first.status_code == 200
        assert second.status_code == 404
        assert admin_client.get("/api/admin/reports").get_json() == []
        row = run_sql("SELECT status, resolved_by FROM reports")[0]
        assert row == {"status": "dismissed", "resolved_by": admin_client.user["id"]}
        assert run_sql("SELECT COUNT(*) AS n FROM posts")[0]["n"] == 1

    def test_delete_post_removes_it_and_its_image(self, admin_client, make_user, make_post, run_sql, tmp_uploads):
        """Arrange: post with an image file. Act: admin deletes. Assert: row and file gone; second delete 404."""
        # Arrange
        image = tmp_uploads / "posts" / "pic.png"
        image.write_bytes(b"img")
        post_id = make_post(make_user(), image_url="/uploads/posts/pic.png")
        # Act
        response = admin_client.delete(f"/api/admin/posts/{post_id}")
        # Assert
        assert response.status_code == 200
        assert not image.exists()
        assert run_sql("SELECT COUNT(*) AS n FROM posts")[0]["n"] == 0
        assert admin_client.delete(f"/api/admin/posts/{post_id}").status_code == 404


class TestPendingComments:
    """Reviewing comments held by the toxicity check."""

    def test_approve_publishes_the_comment(self, admin_client, make_user, make_post, client_for):
        """Arrange: held comment. Act: list, approve. Assert: listed with reason, then visible to all."""
        # Arrange
        author = make_user(name="Hot Head")
        post_id = make_post(author)
        client_for(author).post(f"/api/posts/{post_id}/comments", json={"body": "you are an idiot"})
        # Act
        pending = admin_client.get("/api/admin/comments/pending").get_json()
        approved = admin_client.post(f"/api/admin/comments/{pending[0]['id']}/approve")
        # Assert
        assert pending[0]["moderation_reason"] == "insult"
        assert pending[0]["author"]["name"] == "Hot Head"
        assert approved.status_code == 200
        visible = client_for(make_user()).get(f"/api/posts/{post_id}/comments").get_json()
        assert [c["status"] for c in visible] == ["visible"]
        assert admin_client.post(f"/api/admin/comments/{pending[0]['id']}/approve").status_code == 404


class TestUserModeration:
    """Listing, banning, and promoting users."""

    def test_list_users_shows_emails_and_report_counts(self, admin_client, make_user, make_post, client_for):
        """Arrange: user with a reported post. Act: search by email. Assert: counts and email."""
        # Arrange
        troll = make_user(email="troll@example.com")
        post_id = make_post(troll)
        client_for(make_user()).post(f"/api/posts/{post_id}/report", json={"reason": "Spam"})
        # Act
        users = admin_client.get("/api/admin/users?q=troll@").get_json()
        # Assert
        assert users == [{
            "id": troll["id"], "name": troll["name"], "email": "troll@example.com",
            "community_tag": troll["community_tag"], "role": "user", "is_banned": False,
            "is_agent": False, "post_count": 1, "reports_against": 1,
        }]

    def test_ban_logs_user_out_and_unban_restores(self, admin_client, make_user, client_for):
        """Arrange: logged-in user. Act: ban, then unban. Assert: session dies, flag toggles."""
        # Arrange
        target = make_user()
        target_client = client_for(target)
        # Act
        banned = admin_client.post(f"/api/admin/users/{target['id']}/ban")
        me_after_ban = target_client.get("/api/me")
        unbanned = admin_client.post(f"/api/admin/users/{target['id']}/unban")
        # Assert
        assert banned.status_code == 200
        assert me_after_ban.status_code == 401
        assert unbanned.status_code == 200
        assert admin_client.get("/api/admin/users").get_json()[-1]["is_banned"] is False

    def test_ban_rules(self, admin_client, make_user):
        """Arrange: another admin. Act: ban admin, self, missing user. Assert: 403, 400, 404."""
        # Arrange
        other_admin = make_user(role="admin")
        # Act + Assert
        assert admin_client.post(f"/api/admin/users/{other_admin['id']}/ban").status_code == 403
        assert admin_client.post(f"/api/admin/users/{admin_client.user['id']}/ban").status_code == 400
        assert admin_client.post("/api/admin/users/999/ban").status_code == 404

    def test_designate_and_remove_moderators(self, admin_client, make_user, client_for):
        """Arrange: regular user. Act: promote, then demote. Assert: admin access follows the role."""
        # Arrange
        user = make_user()
        user_client = client_for(user)
        # Act + Assert
        assert admin_client.post(f"/api/admin/users/{user['id']}/role", json={"role": "admin"}).status_code == 200
        assert user_client.get("/api/admin/reports").status_code == 200
        assert admin_client.post(f"/api/admin/users/{user['id']}/role", json={"role": "user"}).status_code == 200
        assert user_client.get("/api/admin/reports").status_code == 403

    def test_role_validation(self, admin_client, make_user):
        """Arrange: user. Act: invalid role, self-demotion. Assert: 400 both."""
        # Arrange
        user = make_user()
        # Act + Assert
        assert admin_client.post(f"/api/admin/users/{user['id']}/role", json={"role": "god"}).status_code == 400
        assert admin_client.post(f"/api/admin/users/{admin_client.user['id']}/role", json={"role": "user"}).status_code == 400
