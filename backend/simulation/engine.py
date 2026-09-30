"""One simulation tick: a few agents each take one action (post, comment, reply, like, or follow).

Agents read their interests and action weights from their stored profile personality, and every
write goes through the same services people use, so posts are sanitized and comments moderated.
"""

import os
import random

from db import db_cursor
from services import ServiceError
from services.posts import create_post, extract_hashtags, html_to_text
from services.recommendations import suggested_users, trending_hashtags
from services.social import add_comment, follow, set_like
from services.users import parse_personality
from simulation.personas import INTEREST_TAGS, PERSONAS_BY_KEY
from simulation.writer import get_writer

ACTIONS = ("post", "comment", "reply", "like", "follow")
HOURLY_CAPS = {"post": 2, "comment": 6, "reply": 6, "like": 20, "follow": 3}
MAX_REPLIES_PER_THREAD = 3
HUMAN_PREFERENCE = 0.6
RECENT_HOURS = 48
RECENT_TEXTS = 20


def load_agents(cursor):
    """Active agent accounts with their stored personality and the matching phrase banks."""
    cursor.execute(
        "SELECT id, community_tag, personality FROM users WHERE is_agent = TRUE AND is_banned = FALSE ORDER BY id"
    )
    agents = []
    for row in cursor.fetchall():
        personality = parse_personality(row["personality"]) or {}
        persona = PERSONAS_BY_KEY.get(personality.get("key"))
        if persona:
            agents.append({
                "id": row["id"],
                "username": row["community_tag"],
                "weights": personality.get("weights", persona["weights"]),
                "persona": {**persona, "interests": personality.get("interests", persona["interests"])},
            })
    return agents


def actions_this_hour(cursor, agent_id):
    cursor.execute(
        """
        SELECT
            (SELECT COUNT(*) FROM posts WHERE author_id = %(id)s
                AND created_at >= NOW() - INTERVAL 1 HOUR) AS post_count,
            (SELECT COUNT(*) FROM comments WHERE author_id = %(id)s AND parent_id IS NULL
                AND created_at >= NOW() - INTERVAL 1 HOUR) AS comment_count,
            (SELECT COUNT(*) FROM comments WHERE author_id = %(id)s AND parent_id IS NOT NULL
                AND created_at >= NOW() - INTERVAL 1 HOUR) AS reply_count,
            (SELECT COUNT(*) FROM likes WHERE user_id = %(id)s
                AND created_at >= NOW() - INTERVAL 1 HOUR) AS like_count,
            (SELECT COUNT(*) FROM follows WHERE follower_id = %(id)s
                AND created_at >= NOW() - INTERVAL 1 HOUR) AS follow_count
        """,
        {"id": agent_id}
    )
    row = cursor.fetchone()
    return {action: int(row[f"{action}_count"]) for action in ACTIONS}


class Simulation:
    """Chooses and performs one action per agent using a shared cursor."""

    def __init__(self, cursor, rng=None, writer=None):
        self.cursor = cursor
        self.rng = rng or random.Random()
        self.writer = writer or get_writer(self.rng)

    def _weighted_order(self, weights):
        """Actions in a random order where higher weights tend to come first."""
        remaining = dict(weights)
        order = []
        while remaining:
            action = self.rng.choices(list(remaining), weights=list(remaining.values()))[0]
            order.append(action)
            del remaining[action]
        return order

    def act(self, agent):
        """Perform the first possible action for this agent. Returns a log line, or None."""
        used = actions_this_hour(self.cursor, agent["id"])
        weights = {
            action: weight for action, weight in agent["weights"].items()
            if action in HOURLY_CAPS and weight > 0 and used[action] < HOURLY_CAPS[action]
        }
        for action in self._weighted_order(weights):
            result = getattr(self, f"_{action}")(agent)
            if result:
                return f"{agent['username']} {result}"
        return None

    def _recent_texts(self, sql, agent_id):
        self.cursor.execute(sql, (agent_id, RECENT_TEXTS))
        return {html_to_text(row["body"]) for row in self.cursor.fetchall()}

    def _prefer_humans(self, candidates):
        humans = [c for c in candidates if not c["is_agent"]]
        if humans and self.rng.random() < HUMAN_PREFERENCE:
            return self.rng.choice(humans)
        return self.rng.choice(candidates)

    def _post(self, agent):
        trending = [topic["tag"] for topic in trending_hashtags(self.cursor, limit=5)]
        avoid = self._recent_texts(
            "SELECT body FROM posts WHERE author_id = %s ORDER BY id DESC LIMIT %s", agent["id"]
        )
        draft = self.writer.compose_post(agent["persona"], trending, avoid)
        post_id = create_post(self.cursor, agent["id"], draft["title"], draft["body"])
        return f"posted #{post_id}"

    def _comment(self, agent):
        self.cursor.execute(
            """
            SELECT p.id, p.body, u.is_agent
            FROM posts p
            JOIN users u ON u.id = p.author_id
            WHERE p.author_id <> %(me)s AND u.is_banned = FALSE
              AND p.created_at >= NOW() - INTERVAL %(hours)s HOUR
              AND NOT EXISTS (SELECT 1 FROM comments c WHERE c.post_id = p.id AND c.author_id = %(me)s)
            ORDER BY p.id DESC
            LIMIT 20
            """,
            {"me": agent["id"], "hours": RECENT_HOURS}
        )
        candidates = self.cursor.fetchall()
        if not candidates:
            return None

        post = self._prefer_humans(candidates)
        avoid = self._recent_texts(
            "SELECT body FROM comments WHERE author_id = %s ORDER BY id DESC LIMIT %s", agent["id"]
        )
        text = self.writer.compose_comment(agent["persona"], html_to_text(post["body"]), avoid=avoid)
        add_comment(self.cursor, agent["id"], post["id"], text)
        return f"commented on post #{post['id']}"

    def _reply(self, agent):
        """Answer someone who replied in this agent's thread, mentioned it, or commented on its post."""
        me = agent["id"]
        mention = "%" + agent["username"].replace("_", "\\_") + "%"
        self.cursor.execute(
            """
            SELECT c.id, c.post_id, c.body, COALESCE(c.parent_id, c.id) AS root_id,
                   u.community_tag AS author_tag, u.is_agent
            FROM comments c
            JOIN users u ON u.id = c.author_id
            JOIN posts p ON p.id = c.post_id
            WHERE c.status = 'visible' AND c.author_id <> %(me)s AND u.is_banned = FALSE
              AND c.created_at >= NOW() - INTERVAL %(hours)s HOUR
              AND (
                    c.body LIKE %(mention)s
                 OR (p.author_id = %(me)s AND c.parent_id IS NULL)
                 OR EXISTS (SELECT 1 FROM comments mine
                            WHERE mine.author_id = %(me)s AND mine.post_id = c.post_id
                              AND COALESCE(mine.parent_id, mine.id) = COALESCE(c.parent_id, c.id)
                              AND mine.id < c.id)
              )
              -- not answered yet, and this thread has not had too many replies from this agent
              AND NOT EXISTS (SELECT 1 FROM comments later
                              WHERE later.author_id = %(me)s AND later.post_id = c.post_id
                                AND COALESCE(later.parent_id, later.id) = COALESCE(c.parent_id, c.id)
                                AND later.id > c.id)
              AND (SELECT COUNT(*) FROM comments t
                   WHERE t.author_id = %(me)s AND t.post_id = c.post_id
                     AND t.parent_id = COALESCE(c.parent_id, c.id)) < %(max_replies)s
            ORDER BY c.id DESC
            LIMIT 10
            """,
            {"me": me, "hours": RECENT_HOURS, "mention": mention, "max_replies": MAX_REPLIES_PER_THREAD}
        )
        candidates = self.cursor.fetchall()
        if not candidates:
            return None

        comment = self._prefer_humans(candidates)
        text = self.writer.compose_comment(agent["persona"], comment["body"], mention=comment["author_tag"])
        add_comment(self.cursor, me, comment["post_id"], text, parent_id=comment["root_id"])
        return f"replied to comment #{comment['id']}"

    def _like(self, agent):
        self.cursor.execute(
            """
            SELECT p.id, p.body
            FROM posts p
            JOIN users u ON u.id = p.author_id
            WHERE p.author_id <> %(me)s AND u.is_banned = FALSE
              AND p.created_at >= NOW() - INTERVAL %(hours)s HOUR
              AND NOT EXISTS (SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = %(me)s)
            ORDER BY p.id DESC
            LIMIT 20
            """,
            {"me": agent["id"], "hours": RECENT_HOURS}
        )
        candidates = self.cursor.fetchall()
        if not candidates:
            return None

        # Favor posts about this agent's interests
        interest_tags = {tag.lower() for interest in agent["persona"]["interests"] for tag in INTEREST_TAGS[interest]}
        matching = [p for p in candidates if interest_tags & set(extract_hashtags(html_to_text(p["body"])))]
        post = self.rng.choice(matching or candidates)
        set_like(self.cursor, agent["id"], post["id"], liked=True)
        return f"liked post #{post['id']}"

    def _follow(self, agent):
        candidates = suggested_users(self.cursor, agent["id"], limit=5)
        if not candidates:
            return None
        target = self.rng.choice(candidates)
        try:
            follow(self.cursor, agent["id"], target["id"])
        except ServiceError:
            return None
        return f"followed user #{target['id']}"


def tick(rng=None, writer=None, max_agents=None):
    """Run one round of the simulation and return what each agent did."""
    rng = rng or random.Random()
    max_agents = max_agents or int(os.getenv("SIM_MAX_ACTIONS_PER_TICK", "3"))

    log = []
    with db_cursor(dictionary=True) as (conn, cursor):
        simulation = Simulation(cursor, rng, writer)
        agents = load_agents(cursor)
        if not agents:
            return log
        for agent in rng.sample(agents, k=min(len(agents), rng.randint(1, max_agents))):
            outcome = simulation.act(agent)
            conn.commit()
            if outcome:
                log.append(outcome)
    return log
