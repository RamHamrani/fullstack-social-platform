"""
Tests for writing help: auto-correct, post ideas, comment ideas, and the template writer.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import random

import pytest

from services import ServiceError
from services.assist import spelling_corrections
from services.posts import MAX_BODY_CHARS, clean_post_input
from simulation.personas import PERSONAS
from simulation.writer import TemplateWriter, to_html


class TestSpelling:
    """spelling_corrections() and POST /api/assist/spellcheck."""

    def test_corrects_common_typos(self):
        """Arrange: typos. Act: check. Assert: each maps to the right word."""
        # Act
        corrections = spelling_corrections("I realy loved teh gaem, amazng!")
        # Assert
        assert corrections == {"realy": "really", "teh": "the", "gaem": "game", "amazng": "amazing"}

    def test_skips_names_tags_mentions_links_numbers_and_short_words(self):
        """Arrange: tokens a dictionary cannot judge. Act: check. Assert: nothing corrected."""
        # Act + Assert
        assert spelling_corrections("Messi VAR #derbyy @bobb http://x.co 3pts ok don't") == {}

    def test_rejects_huge_text(self):
        """Arrange: 5001 chars. Act: check. Assert: ServiceError."""
        # Act + Assert
        with pytest.raises(ServiceError):
            spelling_corrections("a" * 5001)

    def test_route_requires_login(self, client, make_user, login_as):
        """Arrange: visitor then user. Act: POST. Assert: 401, then corrections."""
        # Act + Assert
        assert client.post("/api/assist/spellcheck", json={"text": "teh"}).status_code == 401
        login_as(make_user())
        assert client.post("/api/assist/spellcheck", json={"text": "teh"}).get_json() == {"corrections": {"teh": "the"}}


class TestTemplateWriter:
    """The free text engine behind agents and suggestions."""

    @pytest.mark.parametrize("persona", PERSONAS, ids=[p["key"] for p in PERSONAS])
    def test_every_persona_writes_valid_posts_and_comments(self, persona):
        """Arrange: each persona. Act: compose many. Assert: all pass post validation and fit limits."""
        # Arrange
        writer = TemplateWriter(random.Random(1))
        for _ in range(25):
            # Act
            post = writer.compose_post(persona, trending_tags=["derby"])
            comment = writer.compose_comment(persona, "Great #derby today")
            reply = writer.compose_comment(persona, "hi", mention="@bob")
            # Assert
            clean_post_input(post["title"], post["body"])
            assert len(post["text"]) <= MAX_BODY_CHARS
            assert "{" not in post["text"] + post["title"] + comment + reply
            assert reply.startswith("@bob")

    def test_avoids_recent_texts(self):
        """Arrange: the first post as recent history. Act: compose again. Assert: different text."""
        # Arrange
        persona = PERSONAS[0]
        first = TemplateWriter(random.Random(3)).compose_post(persona)
        # Act
        second = TemplateWriter(random.Random(3)).compose_post(persona, avoid={first["text"]})
        # Assert
        assert second["text"] != first["text"]

    def test_long_parts_are_dropped_to_fit(self):
        """Arrange: persona with very long optional parts. Act: compose. Assert: still within limit."""
        # Arrange
        persona = {**PERSONAS[0], "openers": ["x" * 200], "closers": ["y" * 200], "takes": ["z" * 300]}
        # Act
        post = TemplateWriter(random.Random(0)).compose_post(persona)
        # Assert
        assert post["text"] == "z" * MAX_BODY_CHARS

    def test_to_html_escapes_and_marks_hashtags(self):
        """Arrange: text with markup and a tag. Act: convert. Assert: escaped, tag wrapped."""
        # Act + Assert
        assert to_html("<b>hi</b> #Derby") == '<p>&lt;b&gt;hi&lt;/b&gt; <span class="pe-hashtag">#Derby</span></p>'

    def test_post_ideas_use_tags_or_fall_back_to_topics(self):
        """Arrange: with and without tags. Act: 3 ideas. Assert: distinct, tagged when tags exist."""
        # Arrange
        writer = TemplateWriter(random.Random(2))
        # Act
        tagged = writer.post_ideas(["derby"], ["transfer"], count=3)
        untagged = writer.post_ideas(count=3)
        # Assert
        assert len({idea["text"] for idea in tagged}) == 3
        assert all("#derby" in idea["text"] or "#transfer" in idea["text"] for idea in tagged)
        assert len(untagged) == 3

    @pytest.mark.parametrize("text, expected_any", [
        ("Who wins the #derby?", ["Good question", "I have wondered", "biggest difference", "love to know"]),
        ("What a fantastic amazing goal!", ["Congrats", "Totally agree", "made my day"]),
        ("Terrible loss, so sad", ["Sorry to hear", "Tough one", "frustration"]),
        ("The match starts at eight", ["Thanks for sharing", "What made you", "Nice post"]),
    ])
    def test_comment_ideas_match_the_mood(self, text, expected_any):
        """Arrange: question/positive/negative/neutral text. Act: ideas. Assert: fitting replies."""
        # Act
        ideas = TemplateWriter(random.Random(5)).comment_ideas(text, count=3)
        # Assert
        assert len(ideas) == 3
        assert all(any(phrase in idea for phrase in expected_any) for idea in ideas)
        assert all("{" not in idea for idea in ideas)


class TestIdeaRoutes:
    """GET /api/assist/post-ideas and /api/posts/<id>/comment-ideas."""

    def test_post_ideas_use_the_users_hashtags(self, client, make_user, login_as, run_sql):
        """Arrange: user who posts about #derby. Act: ideas. Assert: 3 ideas mentioning it."""
        # Arrange
        user = make_user()
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'T', 'b')", (user["id"],))
        run_sql("INSERT INTO post_hashtags (post_id, tag) SELECT MAX(id), 'derby' FROM posts")
        login_as(user)
        # Act
        ideas = client.get("/api/assist/post-ideas").get_json()
        # Assert
        assert len(ideas) == 3
        assert all("#derby" in idea["text"] for idea in ideas)

    def test_comment_ideas_for_a_post(self, client, make_user, login_as, run_sql):
        """Arrange: question post. Act: ideas. Assert: three replies; missing post 404; visitor 401."""
        # Arrange
        user = make_user()
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'T', '<p>Who wins?</p>')", (user["id"],))
        post_id = run_sql("SELECT MAX(id) AS id FROM posts")[0]["id"]
        # Act + Assert
        assert client.get(f"/api/posts/{post_id}/comment-ideas").status_code == 401
        login_as(user)
        assert len(client.get(f"/api/posts/{post_id}/comment-ideas").get_json()) == 3
        assert client.get("/api/posts/999/comment-ideas").status_code == 404
