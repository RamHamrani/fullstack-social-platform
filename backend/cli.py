"""Flask CLI commands: `flask --app app <command>`."""

import click

from db import db_cursor, init_database
from services import ServiceError
from services.admin import make_admin
from simulation.seed import seed_agents


def register_cli(app):
    @app.cli.command("init-db")
    def init_db_command():
        """Create or upgrade all database tables."""
        init_database()
        click.echo("Database ready.")

    @app.cli.command("make-admin")
    @click.argument("email")
    def make_admin_command(email):
        """Give the account with EMAIL moderator (admin) rights."""
        with db_cursor(dictionary=True) as (conn, cursor):
            try:
                make_admin(cursor, email)
            except ServiceError as err:
                raise click.ClickException(err.message)
            conn.commit()
        click.echo(f"{email} is now an admin.")

    @app.cli.command("seed-agents")
    def seed_agents_command():
        """Create (or refresh) the 10 AI agent accounts."""
        with db_cursor(dictionary=True) as (conn, cursor):
            created = seed_agents(cursor)
            conn.commit()
        click.echo(f"Agents ready ({created} new).")
