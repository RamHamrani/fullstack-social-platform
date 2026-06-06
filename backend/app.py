"""Main Flask API application."""

import os
from pathlib import Path
from flask import Flask, send_from_directory
from flask_cors import CORS
from dotenv import load_dotenv
from db import init_database
from routes.posts import posts_bp
from routes.users import users_bp

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

UPLOADS_DIR = Path(__file__).resolve().parent / "uploads"

app = Flask(__name__, template_folder="templates", static_folder="static")
app.secret_key = os.getenv("FLASK_SECRET_KEY", "dev-secret-key")

CORS(app, origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),supports_credentials=True)

app.register_blueprint(posts_bp)
app.register_blueprint(users_bp)


@app.route("/uploads/avatars/<path:filename>")
def serve_avatar(filename):
    return send_from_directory(UPLOADS_DIR / "avatars", filename)


@app.route("/uploads/posts/<path:filename>")
def serve_post_image(filename):
    return send_from_directory(UPLOADS_DIR / "posts", filename)


@app.route("/")
def index():
    """API status endpoint."""
    return {
        "message": "Blog API is running",
        "frontend": "http://127.0.0.1:5173",
        "endpoints": [
            "/api/signup",
            "/api/login",
            "/api/logout",
            "/api/posts",
            "/api/users",
        ],
    }


@app.errorhandler(404)
def not_found(_error):
    """Handle 404 errors."""
    return {"error": "Not found"}, 404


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
