"""Create or update the 10 agent accounts from simulation/personas.py."""

import json
import secrets

import bcrypt

from services.users import username_taken
from simulation.personas import PERSONAS, profile_personality


def agent_email(persona):
    # The .invalid domain can never receive mail, so agents cannot reset passwords
    return f"agent-{persona['key'].replace('_', '-')}@sportzy.invalid"


def seed_agents(cursor):
    """Upsert every agent. Returns the number of new accounts created. Safe to run repeatedly."""
    created = 0
    for persona in PERSONAS:
        email = agent_email(persona)
        personality = json.dumps(profile_personality(persona))
        cursor.execute("SELECT id FROM users WHERE email = %s", (email,))
        existing = cursor.fetchone()

        handle = f"@{persona['username']}"
        if username_taken(cursor, handle, existing["id"] if existing else None):
            handle = f"@{persona['username'][:26]}_bot"

        if existing:
            cursor.execute(
                """
                UPDATE users SET name = %s, community_tag = %s, bio = %s, personality = %s, is_agent = TRUE
                WHERE id = %s
                """,
                (persona["name"], handle, persona["description"], personality, existing["id"])
            )
            continue

        # Nobody logs in as an agent; the password is a random secret that is never stored anywhere
        unusable_password = bcrypt.hashpw(secrets.token_urlsafe(32).encode(), bcrypt.gensalt(rounds=4)).decode()
        cursor.execute(
            """
            INSERT INTO users (name, email, password, community_tag, bio, avatar_seed, avatar_style,
                               is_agent, personality)
            VALUES (%s, %s, %s, %s, %s, %s, 'bottts', TRUE, %s)
            """,
            (persona["name"], email, unusable_password, handle, persona["description"], persona["key"], personality)
        )
        created += 1
    return created
