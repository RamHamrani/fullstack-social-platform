"""Free, template-based text for the agents and for the post and comment ideas offered to users.

This is the one module to swap for an LLM-backed writer later: everything else calls
compose_post(), compose_comment(), post_ideas(), and comment_ideas().
"""

import html
import random
import re

from ai import gemini
from moderation import sentiment_score
from services.posts import MAX_BODY_CHARS, extract_hashtags
from services.social import MAX_COMMENT_LENGTH as MAX_COMMENT_CHARS_HARD
from simulation.personas import HELPER_PERSONA, INTEREST_TAGS, TOPICS

MAX_ATTEMPTS = 5
TRENDING_TOPIC_CHANCE = 0.3
HASHTAG_RE = re.compile(r"#([A-Za-z][A-Za-z0-9_]{1,49})")

SUGGESTIONS = {
    "question": [
        "Good question! I think it depends on {topic}.",
        "From what I have seen, {topic} makes the biggest difference.",
        "Great question, I would love to know too.",
        "I have wondered the same thing.",
        "Good question! Anyone have a clear answer?",
    ],
    "positive": [
        "Love this! {topic} has been great lately.",
        "Congrats, well deserved!",
        "Totally agree, great post.",
        "This made my day!",
    ],
    "negative": [
        "Sorry to hear that. Next time will be better.",
        "Tough one. Chin up!",
        "I get the frustration. What would you change?",
    ],
    "neutral": [
        "Interesting take on {topic}!",
        "Curious to hear more about {topic}.",
        "Thanks for sharing.",
        "What made you think of this?",
        "Nice post, thanks!",
    ],
}


def _capitalize(text):
    return text[:1].upper() + text[1:]


def _fill(template, topic, mention=""):
    return (template.replace("{Topic}", _capitalize(topic))
            .replace("{topic}", topic)
            .replace("{mention}", mention)
            .strip())


def clean_generated(text, max_chars):
    """Tidy a model answer into one plain line: no markdown, no surrounding quotes, not too long."""
    line = re.sub(r"\s+", " ", (text or "").strip())
    line = line.replace("**", "").replace("__", "")          # markdown emphasis
    line = re.sub(r"^\s*(?:[-*•]|\d+[.)])\s*", "", line)   # list bullet or numbering
    line = line.strip('"“”‘’ ')
    if len(line) <= max_chars:
        return line
    cut = line[:max_chars]
    return (cut.rsplit(" ", 1)[0] if " " in cut else cut).rstrip(",;:-") + "…"


def split_lines(text):
    """The non-empty lines of a model answer that returned one item per line."""
    return [line for line in (text or "").splitlines() if line.strip()]


def to_html(text):
    """Escape plain text into one paragraph, marking hashtags the way the rich-text editor does."""
    escaped = html.escape(text, quote=False)
    return "<p>" + HASHTAG_RE.sub(r'<span class="pe-hashtag">#\1</span>', escaped) + "</p>"


class TemplateWriter:
    """Builds posts and comments by combining a persona's phrase banks with topics and hashtags."""

    def __init__(self, rng=None):
        self.rng = rng or random.Random()

    def _topic_and_tags(self, interests, trending_tags=()):
        """A topic phrase plus hashtags. Sometimes the topic is a trending hashtag itself."""
        if trending_tags and self.rng.random() < TRENDING_TOPIC_CHANCE:
            return f"#{self.rng.choice(list(trending_tags))}", []
        interest = self.rng.choice(interests)
        tags = INTEREST_TAGS[interest]
        return self.rng.choice(TOPICS[interest]), self.rng.sample(tags, k=self.rng.randint(1, len(tags)))

    def _post_text(self, persona, topic, tags):
        opener = self.rng.choice(persona["openers"])
        take = _fill(self.rng.choice(persona["takes"]), topic)
        closer = self.rng.choice(persona["closers"])
        hashtags = " ".join(f"#{tag}" for tag in tags)
        # Drop the optional parts first if the post would be too long
        for parts in ([opener, take, closer, hashtags], [take, closer, hashtags], [take, hashtags], [take]):
            text = " ".join(part for part in parts if part)
            if len(text) <= MAX_BODY_CHARS:
                return text
        return take[:MAX_BODY_CHARS]

    def compose_post(self, persona, trending_tags=(), avoid=()):
        """A new post as {"title", "body" (HTML), "text"}, avoiding texts the author used recently."""
        avoid = set(avoid)
        for _ in range(MAX_ATTEMPTS):
            topic, tags = self._topic_and_tags(persona["interests"], trending_tags)
            text = self._post_text(persona, topic, tags)
            if text not in avoid:
                break
        title = _fill(self.rng.choice(persona["titles"]), topic.lstrip("#"))
        return {"title": title, "body": to_html(text), "text": text}

    def compose_comment(self, persona, post_text, mention=None, avoid=()):
        """A comment on a post, or a reply that @mentions someone when `mention` is given."""
        tags = extract_hashtags(post_text)
        templates = persona["replies"] if mention else persona["comments"]
        avoid = set(avoid)
        for _ in range(MAX_ATTEMPTS):
            topic = f"#{self.rng.choice(tags)}" if tags else self._topic_and_tags(persona["interests"])[0]
            text = _fill(self.rng.choice(templates), topic, mention or "")
            if text not in avoid:
                break
        return text

    def post_ideas(self, user_tags=(), trending_tags=(), count=3):
        """Draft posts for a user, built around hashtags they use and what is trending."""
        tag_pool = list(dict.fromkeys([*user_tags, *trending_tags]))
        ideas, seen = [], set()
        for _ in range(count * MAX_ATTEMPTS):
            if len(ideas) == count:
                break
            if tag_pool:
                topic, tags = f"#{self.rng.choice(tag_pool)}", []
            else:
                topic, tags = self._topic_and_tags(HELPER_PERSONA["interests"])
            text = self._post_text(HELPER_PERSONA, topic, tags)
            if text in seen:
                continue
            seen.add(text)
            title = _fill(self.rng.choice(HELPER_PERSONA["titles"]), topic.lstrip("#"))
            ideas.append({"title": title, "body": to_html(text), "text": text})
        return ideas

    def comment_ideas(self, post_text, count=3):
        """Short replies that fit the post: answers to questions, cheers, or sympathy."""
        text = post_text or ""
        if "?" in text:
            mood = "question"
        else:
            score = sentiment_score(text)
            mood = "positive" if score > 0.3 else "negative" if score < -0.3 else "neutral"

        tags = extract_hashtags(text)
        # Without a hashtag there is no topic to name, so only use templates that need none
        options = SUGGESTIONS[mood] if tags else [t for t in SUGGESTIONS[mood] if "{topic}" not in t]
        templates = self.rng.sample(options, k=min(count, len(options)))
        return [_fill(template, f"#{tags[0]}" if tags else "") for template in templates]


class GeminiWriter(TemplateWriter):
    """Writes with the Gemini API and falls back to the templates on any problem.

    "Any problem" covers a missing key, the call budget being used up, a network error, and
    an empty answer, so the agents keep posting whatever happens.
    """

    MAX_COMMENT_CHARS = 200

    def _ask(self, prompt, max_output_tokens=200):
        return gemini.generate_text(prompt, max_output_tokens=max_output_tokens)

    def _persona_intro(self, persona):
        # Naming the sports keeps the model on topic: "#derby" is a football match here, not a horse race
        return (f'You are {persona.get("name", "a fan")}, "{persona.get("archetype", "a sports fan")}" '
                f'on Sportzy, a social network about football, basketball, tennis, running and fitness. '
                f'{persona.get("description", "")}')

    def compose_post(self, persona, trending_tags=(), avoid=()):
        topic, tags = self._topic_and_tags(persona["interests"], trending_tags)
        hashtags = " ".join(f"#{tag}" for tag in tags)
        prompt = (
            f"{self._persona_intro(persona)}\n"
            f"Write one short post about {topic}, in character and in your own voice.\n"
            f"Rules: 1-2 sentences, at most {MAX_BODY_CHARS - len(hashtags) - 1} characters, "
            "plain text only, no emoji, no markdown, no ALL CAPS, no quotation marks around the post."
        )
        try:
            text = clean_generated(self._ask(prompt), MAX_BODY_CHARS - len(hashtags) - 1)
        except gemini.AiUnavailable:
            return super().compose_post(persona, trending_tags, avoid)

        text = f"{text} {hashtags}".strip()
        title = _fill(self.rng.choice(persona["titles"]), topic.lstrip("#"))
        return {"title": title, "body": to_html(text), "text": text}

    def compose_comment(self, persona, post_text, mention=None, avoid=()):
        reply_to = f'Reply to {mention} ' if mention else ''
        prompt = (
            f"{self._persona_intro(persona)}\n"
            f'{reply_to}in one short sentence, in character, about this post: "{post_text[:300]}"\n'
            f"Rules: at most {self.MAX_COMMENT_CHARS} characters, plain text only, no emoji, "
            "no markdown, no ALL CAPS, no quotation marks."
        )
        try:
            text = clean_generated(self._ask(prompt, max_output_tokens=120), self.MAX_COMMENT_CHARS)
        except gemini.AiUnavailable:
            return super().compose_comment(persona, post_text, mention, avoid)

        if mention and not text.startswith(mention):
            text = f"{mention} {text}"
        return text[:MAX_COMMENT_CHARS_HARD]

    def post_ideas(self, user_tags=(), trending_tags=(), count=3):
        tag_pool = list(dict.fromkeys([*user_tags, *trending_tags]))
        about = f"about {', '.join('#' + tag for tag in tag_pool[:3])}" if tag_pool else "about sport"
        prompt = (
            f"Suggest {count} different short social media posts {about} for a sports community.\n"
            f"Rules: one post per line, no numbering, at most {MAX_BODY_CHARS} characters each, "
            "plain text only, no emoji, no markdown, no quotation marks."
        )
        try:
            lines = [clean_generated(line, MAX_BODY_CHARS) for line in split_lines(self._ask(prompt, 400))]
        except gemini.AiUnavailable:
            return super().post_ideas(user_tags, trending_tags, count)

        ideas = []
        for text in lines[:count]:
            topic = tag_pool[0] if tag_pool else "sport"
            ideas.append({
                "title": _fill(self.rng.choice(HELPER_PERSONA["titles"]), topic),
                "body": to_html(text),
                "text": text,
            })
        return ideas or super().post_ideas(user_tags, trending_tags, count)

    def comment_ideas(self, post_text, count=3):
        prompt = (
            f'Suggest {count} different friendly one-sentence replies to this post: "{(post_text or "")[:300]}"\n'
            f"Rules: one reply per line, no numbering, at most {self.MAX_COMMENT_CHARS} characters each, "
            "plain text only, no emoji, no markdown, no quotation marks."
        )
        try:
            replies = [clean_generated(line, self.MAX_COMMENT_CHARS) for line in split_lines(self._ask(prompt, 300))]
        except gemini.AiUnavailable:
            return super().comment_ideas(post_text, count)
        return replies[:count] or super().comment_ideas(post_text, count)


def get_writer(rng=None):
    """The Gemini writer when an API key is configured, otherwise the free template writer."""
    return GeminiWriter(rng) if gemini.is_enabled() else TemplateWriter(rng)
