"""
Tests for the local toxicity check that decides whether a comment is held for review.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import pytest

from moderation import check_text, sentiment_score


class TestCheckText:
    """check_text() flags abuse aimed at people but lets criticism of play through."""

    @pytest.mark.parametrize("text, reason", [
        ("you are an idiot", "insult"),
        ("Your take is trash and you should quit", "insult"),
        ("@bob shut up moron", "insult"),
        ("go kill yourself", "threat"),
        ("fuck this team", "profanity"),
        ("You are a worthless disgusting loser", "hostile tone"),
    ])
    def test_flags_toxic_comments(self, text, reason):
        """Arrange: toxic text. Act: check. Assert: flagged with the expected reason."""
        # Act
        result = check_text(text)
        # Assert
        assert result.flagged is True
        assert reason in result.reasons
        assert reason in result.reason_text

    @pytest.mark.parametrize("text", [
        "Great goal! Loved it",
        "That defense was garbage tonight",
        "what the hell was that pass",
        "I hate Mondays",
        "you missed the game, that is sad",
        "I disagree with you, the stats say otherwise",
        "",
        None,
    ])
    def test_allows_normal_comments(self, text):
        """Arrange: harsh-but-fair or neutral text. Act: check. Assert: not flagged, no reason text."""
        # Act
        result = check_text(text)
        # Assert
        assert result.flagged is False
        assert result.reason_text is None

    def test_sentiment_score_range(self):
        """Arrange: positive and negative text. Act: score. Assert: signs match."""
        # Act + Assert
        assert sentiment_score("Great goal! Loved it") > 0.5
        assert sentiment_score("terrible awful horrible") < -0.5
