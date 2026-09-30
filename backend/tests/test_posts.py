"""
Tests for post creation, HTML sanitizing, hashtag extraction, and the three feeds.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import io

import pytest

from db import db_cursor
from services import ServiceError
from services.posts import clean_post_input, create_post, extract_hashtags, html_to_text, sanitize_html


def _insert_post(author_id, title="Title", body="<p>Body</p>"):
    with db_cursor() as (conn, cursor):
        post_id = create_post(cursor, author_id, title, body)
        conn.commit()
    return post_id


class TestSanitizing:
    """sanitize_html() keeps editor formatting and removes anything executable."""

    def test_removes_scripts_and_event_handlers(self):
        """Arrange: XSS payloads. Act: sanitize. Assert: no script, onerror, or javascript: URL."""
        # Arrange
        dirty = ('<p onclick="x()">Hi<script>alert(1)</script></p>'
                 '<img src=x onerror="alert(2)"><a href="javascript:alert(3)">link</a>')
        # Act
        clean = sanitize_html(dirty)
        # Assert
        assert "script" not in clean
        assert "onerror" not in clean and "onclick" not in clean
        assert "javascript:" not in clean
        assert "<img" not in clean

    def test_keeps_formatting_and_safe_links(self):
        """Arrange: bold, italic, link. Act: sanitize. Assert: tags kept, rel added."""
        # Arrange
        dirty = '<p><b><strong class="pe-text--bold">B</strong></b> <i><em>I</em></i> <a href="https://x.com">x</a></p>'
        # Act
        clean = sanitize_html(dirty)
        # Assert
        assert "<strong>B</strong>" in clean
        assert "<em>I</em>" in clean
        assert 'href="https://x.com"' in clean
        assert 'rel="noopener noreferrer nofollow"' in clean

    def test_html_to_text_separates_paragraphs(self):
        """Arrange: two paragraphs. Act: extract text. Assert: words don't merge."""
        # Act + Assert
        assert html_to_text("<p>#goal</p><p>next &amp; more</p>") == "#goal next & more"


class TestHashtags:
    """extract_hashtags() finds unique, lowercase tags."""

    def test_extracts_unique_lowercase_tags(self):
        """Arrange: repeated and mixed-case tags. Act: extract. Assert: unique ordered list."""
        # Act + Assert
        assert extract_hashtags("Go #Derby #derby #MatchDay2026 now") == ["derby", "matchday2026"]

    def test_ignores_non_tags(self):
        """Arrange: '#1', 'a#b', '##'. Act: extract. Assert: nothing."""
        # Act + Assert
        assert extract_hashtags("#1 a#b ## #x") == []

    def test_create_post_indexes_hashtags(self, make_user, run_sql):
        """Arrange: user. Act: create post with tags. Assert: rows in post_hashtags."""
        # Arrange
        user = make_user()
        # Act
        post_id = _insert_post(user["id"], body="<p>Big win #Derby #Goals</p>")
        # Assert
        rows = run_sql("SELECT tag FROM post_hashtags WHERE post_id = %s ORDER BY tag", (post_id,))
        assert [row["tag"] for row in rows] == ["derby", "goals"]


class TestPostValidation:
    """clean_post_input() enforces the same limits as the editor."""

    @pytest.mark.parametrize("title, body, message", [
        ("", "<p>x</p>", "Title is required"),
        ("x" * 256, "<p>x</p>", "Title must be at most"),
        ("T", "<p>   </p>", "Body is required"),
        ("T", "<script>only()</script>", "Body is required"),
        ("T", "<p>" + "a" * 281 + "</p>", "Body must be at most 280"),
        ("T", "<p>" + "a" * 20_001 + "</p>", "Body is too long"),
    ])
    def test_rejects_invalid_input(self, title, body, message):
        """Arrange: invalid title/body. Act: validate. Assert: ServiceError with the rule."""
        # Act + Assert
        with pytest.raises(ServiceError, match=message):
            clean_post_input(title, body)

    def test_280_characters_is_allowed(self):
        """Arrange: exactly 280 visible characters wrapped in tags. Act: validate. Assert: accepted."""
        # Act
        title, body = clean_post_input(" T ", "<p><b>" + "a" * 280 + "</b></p>")
        # Assert
        assert title == "T"
        assert "a" * 280 in body


class TestCreatePostRoute:
    """POST /api/posts."""

    def test_requires_login(self, client, db):
        """Arrange: no session. Act: POST. Assert: 401."""
        # Act
        response = client.post("/api/posts", data={"title": "T", "body": "<p>x</p>"})
        # Assert
        assert response.status_code == 401

    def test_creates_sanitized_post(self, client, make_user, login_as):
        """Arrange: logged-in user. Act: POST with XSS. Assert: 201, clean body, full payload."""
        # Arrange
        user = make_user(name="Alice", username="@alice")
        login_as(user)
        # Act
        response = client.post(
            "/api/posts", data={"title": "Hello", "body": '<p>Hi<img src=x onerror="alert(1)"></p>'}
        )
        # Assert
        assert response.status_code == 201
        post = response.get_json()
        assert post["body"] == "<p>Hi</p>"
        assert post["author_name"] == "Alice"
        assert post["author_username"] == "@alice"
        assert post["created_at"].endswith("Z")
        assert post["like_count"] == 0 and post["liked_by_me"] is False
        assert "author_email" not in post

    def test_invalid_body_returns_400_without_saving_image(self, client, make_user, login_as, tmp_uploads):
        """Arrange: empty body plus an image. Act: POST. Assert: 400 and no file written."""
        # Arrange
        login_as(make_user())
        # Act
        response = client.post(
            "/api/posts",
            data={"title": "T", "body": "", "image": (io.BytesIO(b"img"), "a.png")},
            content_type="multipart/form-data",
        )
        # Assert
        assert response.status_code == 400
        assert list((tmp_uploads / "posts").iterdir()) == []

    def test_saves_image(self, client, make_user, login_as, tmp_uploads):
        """Arrange: valid post with PNG. Act: POST. Assert: 201, image_url set, file on disk."""
        # Arrange
        login_as(make_user())
        # Act
        response = client.post(
            "/api/posts",
            data={"title": "T", "body": "<p>x</p>", "image": (io.BytesIO(b"img"), "photo.PNG")},
            content_type="multipart/form-data",
        )
        # Assert
        assert response.status_code == 201
        image_url = response.get_json()["image_url"]
        assert image_url.startswith("/uploads/posts/") and image_url.endswith(".png")
        assert (tmp_uploads / "posts" / image_url.split("/")[-1]).exists()

    def test_rejects_bad_extension(self, client, make_user, login_as, tmp_uploads):
        """Arrange: .exe upload. Act: POST. Assert: 400."""
        # Arrange
        login_as(make_user())
        # Act
        response = client.post(
            "/api/posts",
            data={"title": "T", "body": "<p>x</p>", "image": (io.BytesIO(b"x"), "virus.exe")},
            content_type="multipart/form-data",
        )
        # Assert
        assert response.status_code == 400
        assert "File type not allowed" in response.get_json()["error"]

    def test_rejects_oversized_image(self, client, make_user, login_as, tmp_uploads, monkeypatch):
        """Arrange: image larger than the limit. Act: POST. Assert: 400."""
        # Arrange
        import routes.posts
        monkeypatch.setattr(routes.posts, "MAX_IMAGE_BYTES", 10)
        login_as(make_user())
        # Act
        response = client.post(
            "/api/posts",
            data={"title": "T", "body": "<p>x</p>", "image": (io.BytesIO(b"x" * 11), "big.png")},
            content_type="multipart/form-data",
        )
        # Assert
        assert response.status_code == 400
        assert "too large" in response.get_json()["error"]


class TestFeeds:
    """GET /api/posts, /api/posts/following, /api/users/<id>/posts."""

    def test_global_feed_is_newest_first_with_cursor(self, client, make_user):
        """Arrange: 3 posts. Act: page of 2, then next page. Assert: correct order and no overlap."""
        # Arrange
        user = make_user()
        ids = [_insert_post(user["id"], title=f"P{i}") for i in range(3)]
        # Act
        first = client.get("/api/posts?limit=2").get_json()
        second = client.get(f"/api/posts?limit=2&before_id={first[-1]['id']}").get_json()
        # Assert
        assert [p["id"] for p in first] == [ids[2], ids[1]]
        assert [p["id"] for p in second] == [ids[0]]

    def test_page_args_are_clamped(self, client, make_user):
        """Arrange: 2 posts. Act: limit=0 and negative before_id. Assert: defaults used."""
        # Arrange
        user = make_user()
        _insert_post(user["id"])
        _insert_post(user["id"])
        # Act
        posts = client.get("/api/posts?limit=0&before_id=-5").get_json()
        # Assert
        assert len(posts) == 2

    def test_banned_authors_are_hidden(self, client, make_user, run_sql):
        """Arrange: post by a banned user. Act: GET feed. Assert: not included."""
        # Arrange
        banned = make_user(is_banned=True)
        _insert_post(banned["id"])
        # Act + Assert
        assert client.get("/api/posts").get_json() == []

    def test_following_feed_requires_login(self, client, db):
        """Arrange: no session. Act: GET following feed. Assert: 401."""
        # Act + Assert
        assert client.get("/api/posts/following").status_code == 401

    def test_following_feed_only_shows_followed_authors(self, client, make_user, login_as, run_sql):
        """Arrange: viewer follows A, not B. Act: GET following. Assert: only A's post."""
        # Arrange
        viewer, followed, stranger = make_user(), make_user(), make_user()
        run_sql("INSERT INTO follows (follower_id, followed_id) VALUES (%s, %s)", (viewer["id"], followed["id"]))
        wanted = _insert_post(followed["id"])
        _insert_post(stranger["id"])
        login_as(viewer)
        # Act
        posts = client.get("/api/posts/following").get_json()
        # Assert
        assert [p["id"] for p in posts] == [wanted]

    def test_user_posts_and_liked_by_me(self, client, make_user, login_as, run_sql):
        """Arrange: author post liked by viewer. Act: GET user posts. Assert: counts and flag."""
        # Arrange
        author, viewer = make_user(), make_user()
        post_id = _insert_post(author["id"])
        run_sql("INSERT INTO likes (user_id, post_id) VALUES (%s, %s)", (viewer["id"], post_id))
        login_as(viewer)
        # Act
        posts = client.get(f"/api/users/{author['id']}/posts").get_json()
        # Assert
        assert posts[0]["like_count"] == 1
        assert posts[0]["liked_by_me"] is True

    def test_user_posts_unknown_user_returns_404(self, client, db):
        """Arrange: empty DB. Act: GET posts of user 999. Assert: 404."""
        # Act + Assert
        assert client.get("/api/users/999/posts").status_code == 404
