"""Writing help: spelling auto-correction, post ideas, and comment ideas (all free and local)."""

import re

from spellchecker import SpellChecker

from services import ServiceError
from services.posts import html_to_text
from services.recommendations import trending_hashtags
from simulation.writer import get_writer

MAX_SPELLCHECK_LENGTH = 5000
MIN_WORD_LENGTH = 3
WORD_RE = re.compile(r"^[^A-Za-z]*([A-Za-z]+)[^A-Za-z]*$")

_checker = None


def _spellchecker():
    global _checker
    if _checker is None:
        _checker = SpellChecker()  # loads the English word list once
    return _checker


def spelling_corrections(text):
    """Map each misspelled word in text to its most likely correction.

    Skips what a dictionary cannot judge: @mentions, #hashtags, links, words with digits
    or apostrophes, very short words, and capitalized words (names of players and teams).
    """
    if len(text or "") > MAX_SPELLCHECK_LENGTH:
        raise ServiceError(f"Text must be at most {MAX_SPELLCHECK_LENGTH} characters")

    candidates = []
    for token in (text or "").split():
        if token.startswith(("@", "#", "http", "www.")) or any(char.isdigit() for char in token):
            continue
        match = WORD_RE.fullmatch(token)
        if not match:
            continue
        word = match.group(1)
        if len(word) >= MIN_WORD_LENGTH and word.islower() and word not in candidates:
            candidates.append(word)

    checker = _spellchecker()
    corrections = {}
    for word in checker.unknown(candidates):
        suggestion = checker.correction(word)
        if suggestion and suggestion != word:
            corrections[word] = suggestion
    return corrections


def post_ideas(cursor, user_id, count=3):
    """Draft posts built around the hashtags this user uses and what is trending now."""
    cursor.execute(
        """
        SELECT ph.tag, COUNT(*) AS uses
        FROM post_hashtags ph
        JOIN posts p ON p.id = ph.post_id
        WHERE p.author_id = %s AND p.created_at >= NOW() - INTERVAL 30 DAY
        GROUP BY ph.tag
        ORDER BY uses DESC
        LIMIT 5
        """,
        (user_id,)
    )
    user_tags = [row["tag"] for row in cursor.fetchall()]
    trending = [topic["tag"] for topic in trending_hashtags(cursor, limit=5)]
    return get_writer().post_ideas(user_tags, trending, count)


def comment_ideas(cursor, post_id, count=3):
    """Replies that fit a post's mood and topic."""
    cursor.execute("SELECT body FROM posts WHERE id = %s", (post_id,))
    post = cursor.fetchone()
    if post is None:
        raise ServiceError("Post not found", 404)
    return get_writer().comment_ideas(html_to_text(post["body"]), count)
