"""
Tests for likes and comments.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import pytest


@pytest.fixture
def make_post(run_sql):
    def _make(author, title="Post"):
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, %s, '<p>Body</p>')", (author["id"], title))
        return run_sql("SELECT MAX(id) AS id FROM posts")[0]["id"]
    return _make


class TestLikes:
    """POST/DELETE /api/posts/<id>/like."""

    def test_like_and_unlike_are_idempotent(self, client, make_user, make_post, login_as):
        """Arrange: post. Act: like twice, unlike twice. Assert: counts 1, 1, 0, 0."""
        # Arrange
        user = make_user()
        post_id = make_post(user)
        login_as(user)
        # Act
        counts = [
            client.post(f"/api/posts/{post_id}/like").get_json()["like_count"],
            client.post(f"/api/posts/{post_id}/like").get_json()["like_count"],
            client.delete(f"/api/posts/{post_id}/like").get_json()["like_count"],
            client.delete(f"/api/posts/{post_id}/like").get_json()["like_count"],
        ]
        # Assert
        assert counts == [1, 1, 0, 0]

    def test_like_counts_every_user(self, make_user, make_post, client_for):
        """Arrange: two users. Act: both like. Assert: count 2; liked_by_me is per viewer."""
        # Arrange
        author, fan, lurker = make_user(), make_user(), make_user()
        post_id = make_post(author)
        # Act
        client_for(author).post(f"/api/posts/{post_id}/like")
        second = client_for(fan).post(f"/api/posts/{post_id}/like").get_json()
        lurker_view = client_for(lurker).get("/api/posts").get_json()[0]
        # Assert
        assert second == {"liked": True, "like_count": 2}
        assert lurker_view["like_count"] == 2
        assert lurker_view["liked_by_me"] is False

    def test_like_requires_login_and_existing_post(self, client, make_user, login_as):
        """Arrange: none, then logged in. Act: like. Assert: 401 then 404."""
        # Act + Assert
        assert client.post("/api/posts/1/like").status_code == 401
        login_as(make_user())
        assert client.post("/api/posts/999/like").status_code == 404


class TestComments:
    """GET/POST /api/posts/<id>/comments and DELETE /api/comments/<id>."""

    def test_add_and_list_comments(self, client, make_user, make_post, login_as):
        """Arrange: post. Act: comment, then list. Assert: 201 and comment in list with author."""
        # Arrange
        user = make_user(name="Alice")
        post_id = make_post(user)
        login_as(user)
        # Act
        created = client.post(f"/api/posts/{post_id}/comments", json={"body": "  Nice match!  "})
        comments = client.get(f"/api/posts/{post_id}/comments").get_json()
        # Assert
        assert created.status_code == 201
        assert created.get_json()["comment"]["body"] == "Nice match!"
        assert [c["body"] for c in comments] == ["Nice match!"]
        assert comments[0]["author"]["name"] == "Alice"
        assert comments[0]["created_at"].endswith("Z")

    def test_feed_comment_count_only_counts_visible(self, client, make_user, make_post, login_as):
        """Arrange: one visible, one held comment. Act: GET feed. Assert: comment_count is 1."""
        # Arrange
        user = make_user()
        post_id = make_post(user)
        login_as(user)
        client.post(f"/api/posts/{post_id}/comments", json={"body": "Good game"})
        client.post(f"/api/posts/{post_id}/comments", json={"body": "you are an idiot"})
        # Act
        post = client.get("/api/posts").get_json()[0]
        # Assert
        assert post["comment_count"] == 1

    def test_toxic_comment_is_held_and_only_author_sees_it(self, make_user, make_post, client_for, run_sql):
        """Arrange: post. Act: toxic comment. Assert: 202 pending; author sees it, others don't."""
        # Arrange
        author, stranger = make_user(), make_user()
        post_id = make_post(author)
        author_client = client_for(author)
        # Act
        response = author_client.post(f"/api/posts/{post_id}/comments", json={"body": "you are an idiot"})
        seen_by_author = author_client.get(f"/api/posts/{post_id}/comments").get_json()
        seen_by_stranger = client_for(stranger).get(f"/api/posts/{post_id}/comments").get_json()
        # Assert
        assert response.status_code == 202
        assert response.get_json()["comment"]["status"] == "pending"
        assert "held for review" in response.get_json()["message"]
        assert len(seen_by_author) == 1
        assert seen_by_stranger == []
        assert run_sql("SELECT moderation_reason FROM comments")[0]["moderation_reason"] == "insult"

    def test_reply_to_reply_attaches_to_root(self, client, make_user, make_post, login_as):
        """Arrange: comment + reply. Act: reply to the reply. Assert: parent is the root comment."""
        # Arrange
        user = make_user()
        post_id = make_post(user)
        login_as(user)
        root = client.post(f"/api/posts/{post_id}/comments", json={"body": "Root"}).get_json()["comment"]
        reply = client.post(f"/api/posts/{post_id}/comments", json={"body": "Reply", "parent_id": root["id"]}).get_json()["comment"]
        # Act
        nested = client.post(
            f"/api/posts/{post_id}/comments", json={"body": "Deeper", "parent_id": reply["id"]}
        ).get_json()["comment"]
        # Assert
        assert reply["parent_id"] == root["id"]
        assert nested["parent_id"] == root["id"]

    @pytest.mark.parametrize("payload, status", [
        ({"body": ""}, 400),
        ({"body": "x" * 501}, 400),
        ({"body": "hi", "parent_id": "abc"}, 400),
        ({"body": "hi", "parent_id": 999}, 404),
    ])
    def test_invalid_comments(self, client, make_user, make_post, login_as, payload, status):
        """Arrange: post. Act: bad payloads. Assert: 400/404."""
        # Arrange
        user = make_user()
        post_id = make_post(user)
        login_as(user)
        # Act + Assert
        assert client.post(f"/api/posts/{post_id}/comments", json=payload).status_code == status

    def test_reply_must_be_on_same_post(self, client, make_user, make_post, login_as):
        """Arrange: comment on post A. Act: reply to it from post B. Assert: 400."""
        # Arrange
        user = make_user()
        post_a, post_b = make_post(user), make_post(user)
        login_as(user)
        root = client.post(f"/api/posts/{post_a}/comments", json={"body": "Root"}).get_json()["comment"]
        # Act
        response = client.post(f"/api/posts/{post_b}/comments", json={"body": "x", "parent_id": root["id"]})
        # Assert
        assert response.status_code == 400

    def test_comments_on_missing_post(self, client, make_user, login_as):
        """Arrange: logged in. Act: list/add on post 999. Assert: 404."""
        # Arrange
        login_as(make_user())
        # Act + Assert
        assert client.get("/api/posts/999/comments").status_code == 404
        assert client.post("/api/posts/999/comments", json={"body": "hi"}).status_code == 404

    def test_delete_permissions(self, make_user, make_post, client_for, run_sql):
        """Arrange: author's comment. Act: stranger, then admin deletes. Assert: 403, 200, then 404."""
        # Arrange
        author, stranger, admin = make_user(), make_user(), make_user(role="admin")
        post_id = make_post(author)
        run_sql("INSERT INTO comments (post_id, author_id, body) VALUES (%s, %s, 'Hi')", (post_id, author["id"]))
        comment_id = run_sql("SELECT id FROM comments")[0]["id"]
        admin_client = client_for(admin)
        # Act
        forbidden = client_for(stranger).delete(f"/api/comments/{comment_id}")
        allowed = admin_client.delete(f"/api/comments/{comment_id}")
        missing = admin_client.delete(f"/api/comments/{comment_id}")
        # Assert
        assert forbidden.status_code == 403
        assert allowed.status_code == 200
        assert missing.status_code == 404
