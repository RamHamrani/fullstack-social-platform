"""Main Flask API application."""

import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from mysql.connector import Error

from cli import register_cli
from db import db_cursor, init_database
from routes.admin import admin_bp
from routes.assist import assist_bp
from routes.discover import discover_bp
from routes.password import password_bp
from routes.posts import posts_bp
from routes.social import social_bp
from routes.users import users_bp
from services import ServiceError

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

UPLOADS_DIR = Path(__file__).resolve().parent / "uploads"

app = Flask(__name__, static_folder=None)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "dev-secret-key")
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024  # uploads are capped at 5 MB, plus form fields

CORS(app, origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","), supports_credentials=True)

app.register_blueprint(admin_bp)
app.register_blueprint(assist_bp)
app.register_blueprint(discover_bp)
app.register_blueprint(password_bp)
app.register_blueprint(posts_bp)
app.register_blueprint(social_bp)
app.register_blueprint(users_bp)
register_cli(app)


@app.before_request
def log_request():
    app.logger.debug("%s %s", request.method, request.path)


@app.route("/uploads/avatars/<path:filename>")
def serve_avatar(filename):
    return send_from_directory(UPLOADS_DIR / "avatars", filename)


@app.route("/uploads/posts/<path:filename>")
def serve_post_image(filename):
    return send_from_directory(UPLOADS_DIR / "posts", filename)


@app.route("/api/health")
def health():
    """Liveness check used by Docker: succeeds only when the database answers."""
    try:
        with db_cursor() as (_conn, cursor):
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Error:
        return {"status": "database unavailable"}, 503
    return {"status": "ok"}


@app.route("/")
def index():
    """API status endpoint."""
    return {"message": "Sportzy API is running", "health": "/api/health"}


@app.errorhandler(ServiceError)
def service_error(err):
    return jsonify({"error": err.message}), err.status


@app.errorhandler(Error)
def database_error(err):
    app.logger.exception("Database error: %s", err)
    return jsonify({"error": "Database error"}), 500


@app.errorhandler(404)
def not_found(_error):
    """Handle 404 errors."""
    return {"error": "Not found"}, 404


@app.errorhandler(413)
def too_large(_error):
    return {"error": "Upload too large. Maximum size is 5 MB."}, 413


@app.errorhandler(500)
def internal_error(_error):
    """Handle 500 errors."""
    return {"error": "Internal server error"}, 500


if __name__ == "__main__":
    print("\nInitializing database...")
    init_database()

    print("\nStarting Flask server...")
    print("Frontend: http://127.0.0.1:5173")
    print("API: http://127.0.0.1:5000\n")

    app.run(
        debug=os.getenv("FLASK_DEBUG", "true").lower() == "true",
        host=os.getenv("FLASK_HOST", "127.0.0.1"),
        port=int(os.getenv("FLASK_PORT", "5000")),
    )
