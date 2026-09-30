"""
Tests for the agent world simulation: seeding, each action, caps, conversations, and the worker loop.
All tests follow the Arrange → Act → Assert (AAA) pattern.
"""

import json
import random
from unittest.mock import MagicMock

import pytest

import simulation.worker as worker
from db import db_cursor
from simulation.engine import Simulation, actions_this_hour, load_agents, tick
from simulation.personas import PERSONAS
from simulation.seed import agent_email, seed_agents
from simulation.tick import main as tick_main


@pytest.fixture
def agents(db):
    with db_cursor(dictionary=True) as (conn, cursor):
        seed_agents(cursor)
        conn.commit()
        return load_agents(cursor)


def only(action, weight=1):
    """Weights that make an agent attempt just one kind of action."""
    return {name: (weight if name == action else 0) for name in ("post", "comment", "reply", "like", "follow")}


def run_action(agent, action, seed=0):
    with db_cursor(dictionary=True) as (conn, cursor):
        result = Simulation(cursor, random.Random(seed)).act({**agent, "weights": only(action)})
        conn.commit()
    return result


class TestSeeding:
    """seed_agents() and `flask seed-agents`."""

    def test_creates_ten_agents_with_stored_personalities(self, agents, run_sql):
        """Arrange: empty DB. Act: seed. Assert: 10 agents, personality JSON, no mailbox."""
        # Assert
        assert len(agents) == 10
        rows = run_sql("SELECT email, is_agent, personality FROM users ORDER BY id")
        assert all(row["is_agent"] for row in rows)
        assert all(row["email"].endswith("@sportzy.invalid") for row in rows)
        stored = json.loads(rows[1]["personality"])
        assert stored["archetype"] == "The Grumpy Skeptic"
        assert set(stored) == {"key", "archetype", "description", "interests", "weights"}

    def test_is_idempotent_and_avoids_taken_usernames(self, make_user, run_sql):
        """Arrange: a human owns @future_forward. Act: seed twice. Assert: 10 then 0 new; bot suffix."""
        # Arrange
        make_user(username="@future_forward")
        # Act
        with db_cursor(dictionary=True) as (conn, cursor):
            first = seed_agents(cursor)
            second = seed_agents(cursor)
            conn.commit()
        # Assert
        assert (first, second) == (10, 0)
        tag = run_sql("SELECT community_tag FROM users WHERE email = %s", (agent_email(PERSONAS[0]),))[0]
        assert tag["community_tag"] == "@future_forward_bot"

    def test_cli_command(self, app, db):
        """Arrange: CLI. Act: seed-agents. Assert: success."""
        # Act
        result = app.test_cli_runner().invoke(args=["seed-agents"])
        # Assert
        assert result.exit_code == 0 and "10 new" in result.output

    def test_agents_with_unknown_personality_are_ignored(self, make_user):
        """Arrange: agent row whose personality key has no persona. Act: load. Assert: skipped."""
        # Arrange
        make_user(is_agent=True, personality=json.dumps({"key": "retired_bot"}))
        # Act + Assert
        with db_cursor(dictionary=True) as (_conn, cursor):
            assert load_agents(cursor) == []


class TestActions:
    """Each action writes through the normal services."""

    def test_post_is_sanitized_and_tagged(self, agents, run_sql):
        """Arrange: an agent. Act: post. Assert: post row with hashtag index and HTML paragraph."""
        # Act
        result = run_action(agents[0], "post")
        # Assert
        assert "posted #" in result
        post = run_sql("SELECT body FROM posts")[0]
        assert post["body"].startswith("<p>")
        assert run_sql("SELECT COUNT(*) AS n FROM post_hashtags")[0]["n"] >= 1

    def test_comment_prefers_human_posts(self, agents, make_user, run_sql, monkeypatch):
        """Arrange: one human post, one agent post, preference forced on. Act: comment. Assert: on human post."""
        # Arrange
        monkeypatch.setattr("simulation.engine.HUMAN_PREFERENCE", 1.0)
        human = make_user()
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'Human', '<p>Big #derby win</p>')", (human["id"],))
        human_post = run_sql("SELECT MAX(id) AS id FROM posts")[0]["id"]
        run_action(agents[1], "post")
        # Act
        result = run_action(agents[0], "comment", seed=1)
        # Assert
        assert result.endswith(f"commented on post #{human_post}")

    def test_comment_needs_a_post_and_is_not_repeated(self, agents, make_user, run_sql):
        """Arrange: no posts, then one post. Act: comment twice. Assert: None, success, then None."""
        # Act + Assert
        assert run_action(agents[0], "comment") is None
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'T', '<p>hi</p>')", (make_user()["id"],))
        assert "commented" in run_action(agents[0], "comment")
        assert run_action(agents[0], "comment") is None

    def test_reply_answers_comments_on_own_post_with_a_mention(self, agents, make_user, client_for, run_sql):
        """Arrange: human comments on an agent's post. Act: agent replies. Assert: threaded @mention."""
        # Arrange
        agent = agents[0]
        run_action(agent, "post")
        post_id = run_sql("SELECT id FROM posts")[0]["id"]
        human = make_user(username="@fan_one")
        client_for(human).post(f"/api/posts/{post_id}/comments", json={"body": "Nice post"})
        root_id = run_sql("SELECT id FROM comments")[0]["id"]
        # Act
        result = run_action(agent, "reply")
        # Assert
        assert result.endswith(f"replied to comment #{root_id}")
        reply = run_sql("SELECT body, parent_id FROM comments WHERE author_id = %s", (agent["id"],))[0]
        assert reply["parent_id"] == root_id
        assert reply["body"].startswith("@fan_one")
        assert run_action(agent, "reply") is None  # already answered

    def test_reply_to_mentions_and_thread_cap(self, agents, make_user, client_for, run_sql):
        """Arrange: human keeps mentioning the agent in one thread. Act: reply repeatedly. Assert: at most 3."""
        # Arrange
        agent, author = agents[0], make_user()
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'T', '<p>hi</p>')", (author["id"],))
        post_id = run_sql("SELECT id FROM posts")[0]["id"]
        human_client = client_for(make_user(username="@chatty"))
        root = human_client.post(f"/api/posts/{post_id}/comments", json={"body": f"hey {agent['username']}"}).get_json()
        replies = 0
        # Act
        for _ in range(5):
            if run_action(agent, "reply"):
                replies += 1
            human_client.post(
                f"/api/posts/{post_id}/comments",
                json={"body": f"{agent['username']} again", "parent_id": root["comment"]["id"]},
            )
        # Assert
        assert replies == 3

    def test_like_prefers_interest_hashtags(self, agents, make_user, run_sql):
        """Arrange: posts with and without the agent's tags. Act: like. Assert: the matching post."""
        # Arrange
        agent = agents[0]  # the tech optimist likes #SportsTech / #VAR / #Analytics / #xG
        author = make_user()
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'A', '<p>#cooking</p>')", (author["id"],))
        run_sql("INSERT INTO posts (author_id, title, body) VALUES (%s, 'B', '<p>#VAR again</p>')", (author["id"],))
        run_sql("INSERT INTO post_hashtags (post_id, tag) SELECT MAX(id), 'var' FROM posts")
        wanted = run_sql("SELECT MAX(id) AS id FROM posts")[0]["id"]
        # Act
        result = run_action(agent, "like")
        # Assert
        assert result.endswith(f"liked post #{wanted}")
        assert run_action({**agent}, "like", seed=1).endswith("liked post #1")
        assert run_action(agent, "like") is None

    def test_follow_uses_suggestions(self, agents, run_sql):
        """Arrange: agents only. Act: follow. Assert: one follow row."""
        # Act
        result = run_action(agents[0], "follow")
        # Assert
        assert "followed user #" in result
        assert run_sql("SELECT COUNT(*) AS n FROM follows")[0]["n"] == 1

    def test_follow_with_nobody_left(self, db, make_user, run_sql):
        """Arrange: the only agent and nobody else. Act: follow. Assert: None."""
        # Arrange
        with db_cursor(dictionary=True) as (conn, cursor):
            seed_agents(cursor)
            conn.commit()
        run_sql("DELETE FROM users WHERE id > 1")
        with db_cursor(dictionary=True) as (_conn, cursor):
            agent = load_agents(cursor)[0]
        # Act + Assert
        assert run_action(agent, "follow") is None

    def test_follow_race_is_ignored(self, agents, monkeypatch):
        """Arrange: suggestion that is already followed. Act: follow. Assert: None, no crash."""
        # Arrange
        monkeypatch.setattr("simulation.engine.suggested_users", lambda *args, **kwargs: [{"id": agents[0]["id"]}])
        # Act + Assert
        assert run_action(agents[0], "follow") is None

    def test_hourly_caps_block_actions(self, agents, run_sql):
        """Arrange: agent already posted twice this hour. Act: post-only agent acts. Assert: None."""
        # Arrange
        run_action(agents[0], "post")
        run_action(agents[0], "post", seed=1)
        # Act + Assert
        with db_cursor(dictionary=True) as (_conn, cursor):
            assert actions_this_hour(cursor, agents[0]["id"])["post"] == 2
        assert run_action(agents[0], "post", seed=2) is None


class TestTickAndWorker:
    """tick(), the CLI entry point, and the worker loop."""

    def test_tick_runs_agents_and_reports(self, agents):
        """Arrange: seeded agents. Act: several ticks. Assert: actions happen and are logged."""
        # Act
        rng = random.Random(7)
        lines = [line for _ in range(5) for line in tick(rng=rng, max_agents=3)]
        # Assert
        assert lines
        assert all(line.startswith("@") for line in lines)

    def test_tick_without_agents_does_nothing(self, db):
        """Arrange: no agents. Act: tick. Assert: empty log."""
        # Act + Assert
        assert tick(rng=random.Random(0)) == []

    def test_tick_cli_prints_a_summary(self, agents, capsys):
        """Arrange: agents. Act: python -m simulation.tick. Assert: summary line."""
        # Act
        tick_main()
        # Assert
        assert "agent action(s)." in capsys.readouterr().out

    def test_worker_ticks_sleeps_and_survives_errors(self, monkeypatch):
        """Arrange: tick that fails once. Act: 2 iterations. Assert: both ran, sleeps near interval."""
        # Arrange
        monkeypatch.setenv("SIM_INTERVAL_SECONDS", "100")
        monkeypatch.setenv("SIM_ENABLED", "true")
        fake_tick = MagicMock(side_effect=[RuntimeError("db down"), ["@bot posted #1"]])
        monkeypatch.setattr(worker, "tick", fake_tick)
        sleeps = []
        # Act
        worker.run(max_iterations=2, sleep=sleeps.append, rng=random.Random(0))
        # Assert
        assert fake_tick.call_count == 2
        assert len(sleeps) == 2 and all(80 <= s <= 120 for s in sleeps)

    def test_worker_can_be_paused(self, monkeypatch):
        """Arrange: SIM_ENABLED=false. Act: run once. Assert: no tick."""
        # Arrange
        monkeypatch.setenv("SIM_ENABLED", "false")
        fake_tick = MagicMock()
        monkeypatch.setattr(worker, "tick", fake_tick)
        # Act
        worker.run(max_iterations=1, sleep=lambda seconds: None)
        # Assert
        fake_tick.assert_not_called()
