"""Local, free toxicity screening for comments before they are published.

Combines a profanity wordlist, a small list of insults and threats, and VADER sentiment.
A flagged comment is held for a moderator instead of being rejected outright.
"""

import re
from dataclasses import dataclass, field

from better_profanity import profanity
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

# Everyday sports talk ("what the hell was that pass") should not be held for review
MILD_WORDS = ["hell", "damn", "damned", "crap", "sucks", "bloody"]

INSULT_WORDS = {
    "idiot", "idiots", "moron", "morons", "stupid", "dumb", "loser", "losers", "trash",
    "garbage", "pathetic", "worthless", "clown", "clowns", "disgusting", "ugly", "fool",
    "imbecile", "brainless", "useless", "scum",
}
THREAT_RE = re.compile(r"\b(kill\s+yourself|kys|hope\s+you\s+die|go\s+die|i\s+will\s+hurt\s+you)\b", re.I)
TARGETED_RE = re.compile(r"\b(you|your|you're|youre|yourself|u|ur)\b|@\w+", re.I)
WORD_RE = re.compile(r"[a-z']+")

# VADER compound runs from -1 (most negative) to +1; only strongly hostile, targeted text is held
HOSTILE_SENTIMENT = -0.7

profanity.load_censor_words(whitelist_words=MILD_WORDS)
_sentiment = SentimentIntensityAnalyzer()


@dataclass
class ModerationResult:
    flagged: bool = False
    reasons: list = field(default_factory=list)

    @property
    def reason_text(self):
        return ", ".join(self.reasons) or None


def sentiment_score(text):
    """VADER compound sentiment of text, from -1.0 to 1.0."""
    return _sentiment.polarity_scores(text or "")["compound"]


def check_text(text):
    """Decide whether text looks toxic enough to hold for review."""
    text = text or ""
    words = set(WORD_RE.findall(text.lower()))
    targeted = bool(TARGETED_RE.search(text))
    reasons = []

    if THREAT_RE.search(text):
        reasons.append("threat")
    if profanity.contains_profanity(text):
        reasons.append("profanity")
    if targeted and words & INSULT_WORDS:
        reasons.append("insult")
    if targeted and sentiment_score(text) <= HOSTILE_SENTIMENT:
        reasons.append("hostile tone")

    return ModerationResult(flagged=bool(reasons), reasons=reasons)
