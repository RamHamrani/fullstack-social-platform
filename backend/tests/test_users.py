"""
Tests for profiles, search, follows, profile edits, and avatar uploads.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import io
import json


class TestProfiles:
    """GET /api/users and /api/users/<id>."""

    def test_public_profile_hides_email_and_includes_stats(self, client, make_user):
        """Arrange: user. Act: GET profile. Assert: stats present, email absent."""
        # Arrange
        user = make_user(name="Alice", bio="Runner")
        # Act
        profile = client.get(f"/api/users/{user['id']}").get_json()
        # Assert
        assert profile["name"] == "Alice"
        assert profile["bio"] == "Runner"
        assert profile["stats"] == {"posts": 0, "followers": 0, "following": 0}
        assert "email" not in profile
        assert profile["personality"] is None

    def test_agent_profile_includes_personality(self, client, make_user):
        """Arrange: agent with personality JSON. Act: GET profile. Assert: parsed personality."""
        # Arrange
        agent = make_user(is_agent=True, personality=json.dumps({"archetype": "The Grumpy Skeptic"}))
        # Act
        profile = client.get(f"/api/users/{agent['id']}").get_json()
        # Assert
        assert profile["is_agent"] is True
        assert profile["personality"]["archetype"] == "The Grumpy Skeptic"

    def test_unknown_user_returns_404(self, client, db):
        """Arrange: empty DB. Act: GET user 999. Assert: 404."""
        # Act + Assert
        assert client.get("/api/users/999").status_code == 404

    def test_user_list_counts_posts_and_skips_banned(self, client, make_user, run_sql):
        """Arrange: active user with a post, banned user. Act: GET list. Assert: one entry, count 1."""
        # Arrange
        active = make_user()
        make_user(is_banned=True)
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'T', 'B')", (active["id"],))
        # Act
        users = client.get("/api/users").get_json()
        # Assert
        assert [(u["id"], u["postsCount"]) for u in users] == [(active["id"], 1)]
        assert "email" not in users[0]


class TestSearch:
    """GET /api/users/search?q=."""

    def test_finds_by_username_and_name(self, client, make_user):
        """Arrange: @runner_1 and 'Anna Runner'. Act: search 'runner'. Assert: both, username first."""
        # Arrange
        by_tag = make_user(name="Zed", username="@runner_1")
        by_name = make_user(name="Anna Runner", username="@anna")
        make_user(name="Other", username="@other")
        # Act
        results = client.get("/api/users/search?q=runner").get_json()
        # Assert
        assert [u["id"] for u in results] == [by_tag["id"], by_name["id"]]

    def test_underscore_is_matched_literally(self, client, make_user):
        """Arrange: @a_b and @axb. Act: search 'a_b'. Assert: only @a_b (no LIKE wildcard)."""
        # Arrange
        literal = make_user(username="@a_bcd")
        make_user(username="@axbcd")
        # Act
        results = client.get("/api/users/search?q=@a_b").get_json()
        # Assert
        assert [u["id"] for u in results] == [literal["id"]]

    def test_does_not_search_emails(self, client, make_user):
        """Arrange: user whose email contains the query. Act: search. Assert: no results."""
        # Arrange
        make_user(email="secret@corp.com", username="@public")
        # Act + Assert
        assert client.get("/api/users/search?q=corp").get_json() == []

    def test_empty_query_returns_empty_list(self, client, db):
        """Arrange: nothing. Act: search ''. Assert: []."""
        # Act + Assert
        assert client.get("/api/users/search?q=").get_json() == []


class TestFollows:
    """POST /api/follow, /api/unfollow and the follower lists."""

    def test_follow_and_unfollow_update_stats(self, client, make_user, login_as):
        """Arrange: two users. Act: follow then unfollow. Assert: stats move 0 → 1 → 0."""
        # Arrange
        me, other = make_user(), make_user()
        login_as(me)
        # Act
        followed = client.post("/api/follow", json={"followed_id": other["id"]})
        unfollowed = client.post("/api/unfollow", json={"followed_id": other["id"]})
        # Assert
        assert followed.status_code == 201
        assert followed.get_json()["target_user_stats"]["followers"] == 1
        assert unfollowed.status_code == 200
        assert unfollowed.get_json()["current_user_stats"]["following"] == 0

    def test_follow_errors(self, client, make_user, login_as):
        """Arrange: logged in. Act: self, unknown, duplicate, bad id. Assert: 400/404/409/400."""
        # Arrange
        me, other = make_user(), make_user()
        login_as(me)
        client.post("/api/follow", json={"followed_id": other["id"]})
        # Act + Assert
        assert client.post("/api/follow", json={"followed_id": me["id"]}).status_code == 400
        assert client.post("/api/follow", json={"followed_id": 999}).status_code == 404
        assert client.post("/api/follow", json={"followed_id": other["id"]}).status_code == 409
        assert client.post("/api/follow", json={"followed_id": "abc"}).status_code == 400

    def test_unfollow_when_not_following_returns_404(self, client, make_user, login_as):
        """Arrange: not following. Act: unfollow. Assert: 404."""
        # Arrange
        me, other = make_user(), make_user()
        login_as(me)
        # Act + Assert
        assert client.post("/api/unfollow", json={"followed_id": other["id"]}).status_code == 404

    def test_follow_requires_login(self, client, db):
        """Arrange: no session. Act: follow. Assert: 401."""
        # Act + Assert
        assert client.post("/api/follow", json={"followed_id": 1}).status_code == 401

    def test_follower_and_following_lists(self, client, make_user, run_sql):
        """Arrange: A follows B. Act: GET both lists. Assert: each side sees the other."""
        # Arrange
        a, b = make_user(), make_user()
        run_sql("INSERT INTO follows (follower_id, followed_id) VALUES (%s, %s)", (a["id"], b["id"]))
        # Act
        followers = client.get(f"/api/users/{b['id']}/followers").get_json()
        following = client.get(f"/api/users/{a['id']}/following").get_json()
        # Assert
        assert [u["id"] for u in followers] == [a["id"]]
        assert [u["id"] for u in following] == [b["id"]]

    def test_lists_for_unknown_user_return_404(self, client, db):
        """Arrange: empty DB. Act: GET lists for 999. Assert: 404 twice."""
        # Act + Assert
        assert client.get("/api/users/999/followers").status_code == 404
        assert client.get("/api/users/999/following").status_code == 404


class TestProfileEdits:
    """PATCH /api/users/me."""

    def test_updates_name_bio_and_username(self, client, make_user, login_as):
        """Arrange: logged-in user. Act: PATCH all fields. Assert: normalized values returned."""
        # Arrange
        login_as(make_user())
        # Act
        response = client.patch("/api/users/me", json={"name": " New ", "bio": "Hi", "community_tag": "New_Tag"})
        # Assert
        assert response.status_code == 200
        body = response.get_json()
        assert (body["name"], body["bio"], body["community_tag"]) == ("New", "Hi", "@new_tag")

    def test_keeping_own_username_is_not_a_conflict(self, client, make_user, login_as):
        """Arrange: user @alice. Act: PATCH community_tag '@alice'. Assert: 200."""
        # Arrange
        login_as(make_user(username="@alice"))
        # Act + Assert
        assert client.patch("/api/users/me", json={"community_tag": "@alice"}).status_code == 200

    def test_rejects_invalid_or_taken_values(self, client, make_user, login_as):
        """Arrange: another user owns @taken. Act: bad PATCHes. Assert: 400/409."""
        # Arrange
        make_user(username="@taken")
        login_as(make_user())
        # Act + Assert
        assert client.patch("/api/users/me", json={"name": ""}).status_code == 400
        assert client.patch("/api/users/me", json={"bio": "x" * 501}).status_code == 400
        assert client.patch("/api/users/me", json={"community_tag": ""}).status_code == 400
        assert client.patch("/api/users/me", json={"community_tag": "a!"}).status_code == 400
        assert client.patch("/api/users/me", json={"community_tag": "taken"}).status_code == 409

    def test_empty_patch_returns_profile(self, client, make_user, login_as):
        """Arrange: logged-in user. Act: PATCH {}. Assert: 200 unchanged."""
        # Arrange
        user = make_user(name="Same")
        login_as(user)
        # Act + Assert
        assert client.patch("/api/users/me", json={}).get_json()["name"] == "Same"


class TestAvatarUpload:
    """POST /api/users/me/avatar."""

    def _upload(self, client, filename="me.png", content=b"img"):
        return client.post(
            "/api/users/me/avatar",
            data={"avatar": (io.BytesIO(content), filename)},
            content_type="multipart/form-data",
        )

    def test_upload_replaces_previous_file(self, client, make_user, login_as, tmp_uploads):
        """Arrange: user uploads twice. Act: second upload. Assert: only the newest file remains."""
        # Arrange
        login_as(make_user())
        first = self._upload(client).get_json()["profile_picture"]
        # Act
        second = self._upload(client).get_json()["profile_picture"]
        # Assert
        files = [path.name for path in (tmp_uploads / "avatars").iterdir()]
        assert files == [second.split("/")[-1]]
        assert first != second

    def test_upload_errors(self, client, make_user, login_as, tmp_uploads, monkeypatch):
        """Arrange: logged in. Act: missing, unnamed, wrong type, too big. Assert: 400 each."""
        # Arrange
        import routes.users
        monkeypatch.setattr(routes.users, "MAX_AVATAR_BYTES", 5)
        login_as(make_user())
        # Act + Assert
        assert client.post("/api/users/me/avatar", data={}, content_type="multipart/form-data").status_code == 400
        assert self._upload(client, filename="").status_code == 400
        assert self._upload(client, filename="me.bmp").status_code == 400
        assert self._upload(client, content=b"x" * 6).status_code == 400
