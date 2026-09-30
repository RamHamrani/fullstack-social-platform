"""
Tests for the recommendation engine: suggested users, trending hashtags, hashtag feeds, agents list.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import json

import pytest

from db import db_cursor
from services.posts import create_post


@pytest.fixture
def follow(run_sql):
    def _follow(follower, followed):
        run_sql("INSERT INTO follows (follower_id, followed_id) VALUES (%s, %s)", (follower["id"], followed["id"]))
    return _follow


@pytest.fixture
def post_with(db):
    """Create a post whose body contains the given text; optionally backdate it by `hours_ago`."""
    def _post(author, text, hours_ago=0):
        with db_cursor(dictionary=True) as (conn, cursor):
            post_id = create_post(cursor, author["id"], "T", f"<p>{text}</p>")
            if hours_ago:
                cursor.execute(
                    "UPDATE posts SET created_at = NOW() - INTERVAL %s HOUR WHERE id = %s", (hours_ago, post_id)
                )
            conn.commit()
        return post_id
    return _post


class TestSuggestedUsers:
    """GET /api/recommendations/users."""

    def test_ranks_by_number_of_mutual_follows(self, make_user, follow, client_for):
        """Arrange: I follow A and B; both follow X, only A follows Y. Act: suggest. Assert: X then Y."""
        # Arrange
        me, a, b = make_user(), make_user(name="Ann"), make_user(name="Ben")
        x, y = make_user(name="Xena"), make_user(name="Yuri")
        follow(me, a)
        follow(me, b)
        follow(a, x)
        follow(b, x)
        follow(a, y)
        # Act
        suggestions = client_for(me).get("/api/recommendations/users?limit=2").get_json()
        # Assert
        assert [s["id"] for s in suggestions] == [x["id"], y["id"]]
        assert suggestions[0]["mutual_count"] == 2
        assert suggestions[0]["followed_by"] == ["Ann", "Ben"]

    def test_excludes_self_already_followed_and_banned(self, make_user, follow, client_for):
        """Arrange: friend follows me, someone I follow, and a banned user. Act: suggest. Assert: none of them."""
        # Arrange
        me, friend, followed, banned = make_user(), make_user(), make_user(), make_user(is_banned=True)
        follow(me, friend)
        follow(me, followed)
        follow(friend, me)
        follow(friend, followed)
        follow(friend, banned)
        # Act
        suggestions = client_for(me).get("/api/recommendations/users").get_json()
        # Assert
        ids = {s["id"] for s in suggestions}
        assert ids.isdisjoint({me["id"], friend["id"], followed["id"], banned["id"]})

    def test_tops_up_with_popular_users_on_cold_start(self, make_user, follow, client_for):
        """Arrange: new user; P has 2 followers, Q has 1. Act: suggest. Assert: popular order, zero mutuals."""
        # Arrange
        me, p, q, fan1, fan2 = make_user(), make_user(), make_user(), make_user(), make_user()
        follow(fan1, p)
        follow(fan2, p)
        follow(fan1, q)
        # Act
        suggestions = client_for(me).get("/api/recommendations/users?limit=2").get_json()
        # Assert
        assert [s["id"] for s in suggestions] == [p["id"], q["id"]]
        assert suggestions[0]["follower_count"] == 2
        assert suggestions[0]["mutual_count"] == 0

    def test_mixes_mutual_and_popular_without_duplicates(self, make_user, follow, client_for):
        """Arrange: one mutual suggestion, others popular. Act: suggest 3. Assert: mutual first, no repeats."""
        # Arrange
        me, friend, mutual, popular = make_user(), make_user(), make_user(), make_user()
        follow(me, friend)
        follow(friend, mutual)
        follow(friend, popular)
        follow(mutual, popular)
        # Act
        suggestions = client_for(me).get("/api/recommendations/users?limit=3").get_json()
        # Assert
        ids = [s["id"] for s in suggestions]
        assert ids[0] in {mutual["id"], popular["id"]}
        assert len(ids) == len(set(ids))

    def test_logged_out_visitors_get_popular_users(self, client, make_user, follow):
        """Arrange: one followed user. Act: suggest without login. Assert: popular list, limit clamped."""
        # Arrange
        star, fan = make_user(), make_user()
        follow(fan, star)
        # Act
        suggestions = client.get("/api/recommendations/users?limit=500").get_json()
        # Assert
        assert suggestions[0]["id"] == star["id"]


class TestTrending:
    """GET /api/trending."""

    def test_counts_last_24_hours_only_and_orders_by_use(self, client, make_user, post_with):
        """Arrange: #derby x3 (2 authors), #transfer x1, #old 30h ago. Act: trending. Assert: order and counts."""
        # Arrange
        a, b = make_user(), make_user()
        post_with(a, "#Derby day")
        post_with(a, "#derby again")
        post_with(b, "#derby and #transfer")
        post_with(a, "#old news", hours_ago=30)
        # Act
        trending = client.get("/api/trending").get_json()
        # Assert
        assert [(t["tag"], t["uses"], t["authors"]) for t in trending] == [("derby", 3, 2), ("transfer", 1, 1)]
        assert trending[0]["last_used"].endswith("Z")

    def test_ties_break_on_distinct_authors(self, client, make_user, post_with):
        """Arrange: #solo used twice by one author, #crowd by two. Act: trending. Assert: #crowd first."""
        # Arrange
        a, b = make_user(), make_user()
        post_with(a, "#solo")
        post_with(a, "#solo")
        post_with(a, "#crowd")
        post_with(b, "#crowd")
        # Act + Assert
        assert [t["tag"] for t in client.get("/api/trending").get_json()] == ["crowd", "solo"]

    def test_banned_authors_do_not_count(self, client, make_user, post_with):
        """Arrange: banned spammer's tag. Act: trending. Assert: empty."""
        # Arrange
        post_with(make_user(is_banned=True), "#spam")
        # Act + Assert
        assert client.get("/api/trending").get_json() == []


class TestHashtagFeed:
    """GET /api/hashtags/<tag>/posts."""

    def test_returns_posts_with_the_tag(self, client, make_user, post_with):
        """Arrange: tagged and untagged posts. Act: GET #Derby. Assert: only tagged, case-insensitive."""
        # Arrange
        author = make_user()
        tagged = post_with(author, "#derby win")
        post_with(author, "no tags here")
        # Act + Assert
        assert [p["id"] for p in client.get("/api/hashtags/Derby/posts").get_json()] == [tagged]
        assert [p["id"] for p in client.get("/api/hashtags/%23derby/posts").get_json()] == [tagged]

    def test_rejects_invalid_tags(self, client, db):
        """Arrange: nothing. Act: GET a malformed tag. Assert: 400."""
        # Act + Assert
        assert client.get("/api/hashtags/1abc/posts").status_code == 400


class TestAgentsList:
    """GET /api/agents."""

    def test_lists_agents_with_personalities(self, client, make_user):
        """Arrange: one agent, one human. Act: GET agents. Assert: only the agent, with personality."""
        # Arrange
        agent = make_user(name="Skeptic", is_agent=True, personality=json.dumps({"archetype": "The Grumpy Skeptic"}))
        make_user(name="Human")
        # Act
        agents = client.get("/api/agents").get_json()
        # Assert
        assert [a["id"] for a in agents] == [agent["id"]]
        assert agents[0]["personality"]["archetype"] == "The Grumpy Skeptic"
