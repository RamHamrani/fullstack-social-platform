"""
Tests for the optional Gemini writer: the call budget, the request it sends, and the fallbacks.
No test ever reaches the network; urlopen is always replaced.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import io
import json
import random
import urllib.error
from datetime import date, datetime, timezone
from unittest.mock import patch

import pytest

from ai import gemini
from db import db_cursor
from simulation.personas import PERSONAS
from simulation.writer import GeminiWriter, TemplateWriter, clean_generated, get_writer


@pytest.fixture
def api_key(monkeypatch, db):
    """Configure a key (and an empty budget table) without touching the real API."""
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.setenv("AI_MAX_CALLS", "50")


def reply(text):
    """A fake HTTP response shaped like the one Gemini returns."""
    body = {"candidates": [{"content": {"parts": [{"text": text}]}}]}
    return io.BytesIO(json.dumps(body).encode())


@pytest.fixture
def gemini_says(api_key):
    """Patch urlopen so Gemini answers with the given texts, one per call."""
    def _says(*texts):
        return patch("urllib.request.urlopen", side_effect=[reply(text) for text in texts])
    return _says


class TestBudget:
    """Calls are counted in the database and capped."""

    def test_never_exceeds_the_limit(self, monkeypatch, db):
        """Arrange: a budget of 3. Act: ask for 5 calls. Assert: 3 succeed, the rest are refused."""
        # Arrange
        monkeypatch.setenv("GEMINI_API_KEY", "test-key")
        monkeypatch.setenv("AI_MAX_CALLS", "3")
        # Act
        results = []
        with patch("urllib.request.urlopen", side_effect=lambda *a, **k: reply("hi")):
            for _ in range(5):
                try:
                    results.append(gemini.generate_text("prompt"))
                except gemini.AiUnavailable as err:
                    results.append(str(err))
        # Assert
        assert results[:3] == ["hi", "hi", "hi"]
        assert all("budget of 3 for today is used up" in result for result in results[3:])
        assert gemini.budget() == {"used": 3, "limit": 3}

    def test_the_budget_resets_on_a_new_day(self, monkeypatch, db):
        """Arrange: a budget of 2, used up today. Act: the next day starts. Assert: calls work again, still capped."""
        # Arrange
        monkeypatch.setenv("GEMINI_API_KEY", "test-key")
        monkeypatch.setenv("AI_MAX_CALLS", "2")
        monkeypatch.setattr(gemini, "quota_day", lambda: date(2026, 10, 27))
        with patch("urllib.request.urlopen", side_effect=lambda *a, **k: reply("hi")):
            gemini.generate_text("prompt")
            gemini.generate_text("prompt")
            with pytest.raises(gemini.AiUnavailable, match="for today is used up"):
                gemini.generate_text("prompt")
            # Act
            monkeypatch.setattr(gemini, "quota_day", lambda: date(2026, 10, 28))
            assert gemini.calls_used() == 0
            results = [gemini.generate_text("prompt"), gemini.generate_text("prompt")]
            # Assert
            assert results == ["hi", "hi"]
            with pytest.raises(gemini.AiUnavailable, match="for today is used up"):
                gemini.generate_text("prompt")
        assert gemini.budget() == {"used": 2, "limit": 2}

    def test_a_count_from_before_daily_budgets_starts_a_new_day(self, monkeypatch, api_key, db):
        """Arrange: the old lifetime counter, used up and without a date. Act: one call. Assert: allowed, counted as today's first."""
        # Arrange
        with db_cursor() as (conn, cursor):
            cursor.execute(
                "INSERT INTO ai_usage (id, calls_used, usage_date) VALUES (1, 50, NULL) "
                "ON DUPLICATE KEY UPDATE calls_used = 50, usage_date = NULL"
            )
            conn.commit()
        # Act
        with patch("urllib.request.urlopen", side_effect=lambda *a, **k: reply("hi")):
            result = gemini.generate_text("prompt")
        # Assert
        assert result == "hi"
        assert gemini.calls_used() == 1

    def test_the_quota_day_follows_pacific_time(self):
        """Arrange: just before and at midnight Pacific (08:00 UTC in winter). Act: get the day. Assert: it changes at 08:00 UTC."""
        # Act + Assert
        assert gemini.quota_day(datetime(2026, 1, 1, 7, 59, tzinfo=timezone.utc)) == date(2025, 12, 31)
        assert gemini.quota_day(datetime(2026, 1, 1, 8, 0, tzinfo=timezone.utc)) == date(2026, 1, 1)

    def test_the_count_is_stored_in_the_database(self, gemini_says, db):
        """Arrange: one call made. Act: read the counter again. Assert: it survived the call."""
        # Act
        with gemini_says("hi"):
            gemini.generate_text("prompt")
        # Assert
        assert gemini.calls_used() == 1

    def test_a_failed_request_still_uses_its_call(self, api_key, db):
        """Arrange: the API errors. Act: one attempt. Assert: refused and counted, so retries are bounded."""
        # Arrange
        error = urllib.error.HTTPError("url", 429, "Too Many Requests", {}, None)
        # Act
        with patch("urllib.request.urlopen", side_effect=error):
            with pytest.raises(gemini.AiUnavailable):
                gemini.generate_text("prompt")
        # Assert
        assert gemini.calls_used() == 1

    def test_disabled_without_a_key_or_budget(self, monkeypatch, db):
        """Arrange: no key, then a zero budget. Act: check. Assert: disabled, and nothing is counted."""
        # Arrange
        monkeypatch.setenv("GEMINI_API_KEY", "")
        # Act + Assert
        assert gemini.is_enabled() is False
        with pytest.raises(gemini.AiUnavailable, match="GEMINI_API_KEY"):
            gemini.generate_text("prompt")
        monkeypatch.setenv("GEMINI_API_KEY", "test-key")
        monkeypatch.setenv("AI_MAX_CALLS", "0")
        assert gemini.is_enabled() is False
        assert gemini.calls_used() == 0

    def test_defaults(self, monkeypatch):
        """Arrange: no settings. Act: read them. Assert: the free model and a 50-call cap."""
        # Arrange
        monkeypatch.delenv("GEMINI_MODEL", raising=False)
        monkeypatch.delenv("AI_MAX_CALLS", raising=False)
        # Act + Assert
        assert gemini.model_name() == "gemini-3.5-flash-lite"
        assert gemini.max_calls() == 50
        monkeypatch.setenv("AI_MAX_CALLS", "not-a-number")
        assert gemini.max_calls() == 50


class TestRequest:
    """What gets sent to Gemini."""

    def test_sends_the_prompt_to_the_free_model_with_the_key_header(self, api_key, db):
        """Arrange: a key. Act: generate. Assert: the URL, header, and JSON body are right."""
        # Act
        with patch("urllib.request.urlopen", side_effect=lambda *a, **k: reply(" Hello ")) as urlopen:
            text = gemini.generate_text("Write a post", max_output_tokens=123)
        # Assert
        request = urlopen.call_args.args[0]
        body = json.loads(request.data)
        assert text == "Hello"
        assert request.full_url.endswith("/models/gemini-3.5-flash-lite:generateContent")
        assert request.get_header("X-goog-api-key") == "test-key"
        assert body["contents"][0]["parts"][0]["text"] == "Write a post"
        assert body["generationConfig"]["maxOutputTokens"] == 123

    @pytest.mark.parametrize("payload", [b"not json", b'{"candidates": []}', b'{"candidates": [{}]}'])
    def test_unusable_answers_are_refused(self, api_key, db, payload):
        """Arrange: a malformed answer. Act: generate. Assert: refused instead of crashing."""
        # Act + Assert
        with patch("urllib.request.urlopen", side_effect=lambda *a, **k: io.BytesIO(payload)):
            with pytest.raises(gemini.AiUnavailable):
                gemini.generate_text("prompt")

    def test_empty_answer_is_refused(self, api_key, db):
        """Arrange: blank text. Act: generate. Assert: refused."""
        # Act + Assert
        with patch("urllib.request.urlopen", side_effect=lambda *a, **k: reply("   ")):
            with pytest.raises(gemini.AiUnavailable, match="empty"):
                gemini.generate_text("prompt")


class TestWriterSelection:
    """get_writer() picks the Gemini writer only when a key is configured."""

    def test_without_a_key(self, monkeypatch):
        """Arrange: no key. Act: get_writer. Assert: the template writer."""
        # Arrange
        monkeypatch.setenv("GEMINI_API_KEY", "")
        # Act + Assert
        assert type(get_writer()) is TemplateWriter

    def test_with_a_key(self, api_key):
        """Arrange: a key. Act: get_writer. Assert: the Gemini writer."""
        # Act + Assert
        assert isinstance(get_writer(), GeminiWriter)


class TestGeminiWriter:
    """Generated posts and comments, and the fallback to templates."""

    def test_post_uses_the_answer_and_keeps_the_hashtags(self, gemini_says, db):
        """Arrange: Gemini answers. Act: compose a post. Assert: its text, with a title and HTML."""
        # Arrange
        writer = GeminiWriter(random.Random(1))
        # Act
        with gemini_says("**The derby** was a masterclass in pressing."):
            post = writer.compose_post(PERSONAS[0], trending_tags=["derby"])
        # Assert
        assert post["text"].startswith("The derby was a masterclass in pressing.")
        assert post["title"]
        assert post["body"].startswith("<p>")
        assert len(post["text"]) <= 280

    def test_comment_and_reply(self, gemini_says, db):
        """Arrange: Gemini answers twice. Act: comment, then reply. Assert: the reply @mentions."""
        # Arrange
        writer = GeminiWriter(random.Random(2))
        # Act
        with gemini_says("Good analysis, the spacing was key.", "I disagree, the press broke down."):
            comment = writer.compose_comment(PERSONAS[1], "Great #derby today")
            replied = writer.compose_comment(PERSONAS[1], "Great #derby today", mention="@bob")
        # Assert
        assert comment == "Good analysis, the spacing was key."
        assert replied.startswith("@bob ")

    def test_ideas_come_back_as_separate_lines(self, gemini_says, db):
        """Arrange: answers with one item per line. Act: ask for ideas. Assert: one call per set."""
        # Arrange
        writer = GeminiWriter(random.Random(3))
        # Act
        with gemini_says("1. First idea\n2. Second idea\n3. Third idea", "Nice one!\nWell played\nCongrats"):
            posts = writer.post_ideas(["derby"], ["transfer"], count=3)
            comments = writer.comment_ideas("We won!", count=3)
        # Assert
        assert [idea["text"] for idea in posts] == ["First idea", "Second idea", "Third idea"]
        assert comments == ["Nice one!", "Well played", "Congrats"]
        assert gemini.calls_used() == 2

    def test_everything_falls_back_to_templates(self, api_key, db):
        """Arrange: every request fails. Act: use all four writer methods. Assert: template output."""
        # Arrange
        writer = GeminiWriter(random.Random(4))
        # Act
        with patch("urllib.request.urlopen", side_effect=OSError("network down")):
            post = writer.compose_post(PERSONAS[0])
            comment = writer.compose_comment(PERSONAS[0], "hi")
            ideas = writer.post_ideas(["derby"])
            replies = writer.comment_ideas("We won!")
        # Assert
        assert post["text"] and post["title"]
        assert comment
        assert len(ideas) == 3 and len(replies) == 3

    def test_used_up_budget_falls_back_without_a_request(self, monkeypatch, db):
        """Arrange: a key but no budget. Act: compose. Assert: template text and no HTTP call."""
        # Arrange
        monkeypatch.setenv("GEMINI_API_KEY", "test-key")
        monkeypatch.setenv("AI_MAX_CALLS", "0")
        writer = GeminiWriter(random.Random(5))
        # Act
        with patch("urllib.request.urlopen") as urlopen:
            post = writer.compose_post(PERSONAS[2])
        # Assert
        assert post["text"]
        urlopen.assert_not_called()

    def test_long_answers_are_trimmed(self, gemini_says, db):
        """Arrange: a very long answer. Act: compose. Assert: it fits the post limit."""
        # Arrange
        writer = GeminiWriter(random.Random(6))
        # Act
        with gemini_says("word " * 200):
            post = writer.compose_post(PERSONAS[3])
        # Assert
        assert len(post["text"]) <= 280

    def test_clean_generated(self):
        """Arrange: messy model output. Act: clean it. Assert: plain, trimmed text."""
        # Act + Assert
        assert clean_generated('- "**Nice** win"', 50) == "Nice win"
        assert clean_generated("a b c d e f", 5).endswith("…")
        assert clean_generated(None, 10) == ""
