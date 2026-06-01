# Architecture

This project uses a separate frontend and backend during local development.

```text
React app (Vite)
    |
    | HTTP requests
    v
Flask REST API
    |
    | mysql-connector-python
    v
MySQL database
```

## Frontend

The frontend is a React application built with Vite. It uses React Router for page navigation and Material UI for interface components.

Main user flows:

- Browse the global feed or the following feed (posts from followed users only)
- View all users and follow/unfollow them
- View a user's profile (name, bio, avatar, stats, posts)
- Sign up and log in
- Create a post with optional image attachment (rich text editor with bold, italic, hyperlinks)
- Infinite scroll pagination on all feeds

## Backend

The backend is a Flask application organized around route blueprints:

- `routes/users.py` — signup, login, logout, user search, follow/unfollow, profile update, avatar upload
- `routes/posts.py` — global feed, following feed, per-user posts, and authenticated post creation with optional image
- `db.py` — MySQL connection settings, table creation/migration, and optional seed logic

Static file serving:
- `/uploads/avatars/<filename>` — profile pictures
- `/uploads/posts/<filename>` — post image attachments

## Data Model

See `database-schema.pdf` for the full ER diagram.

- `users` — stores name, email, hashed password, avatar, bio, and community tag
- `sessions` — stores one active session token per user (foreign key to users)
- `posts` — stores title, rich-text body, optional image URL, and author (foreign key to users)
- `follows` — stores follow relationships between users (follower_id → followed_id)

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/signup` | No | Create a new account |
| POST | `/api/login` | No | Log in, returns session token |
| POST | `/api/logout` | No | Delete session |
| GET | `/api/users` | No | List all users |
| GET | `/api/users/<id>` | No | Get user by ID |
| GET | `/api/users/by-email/<email>` | No | Get user by email |
| GET | `/api/users/search?q=` | No | Search users by name or email |
| PATCH | `/api/users/me` | Yes | Update profile fields |
| POST | `/api/users/me/avatar` | Yes | Upload profile picture |
| GET | `/api/users/<id>/followers` | No | List followers |
| GET | `/api/users/<id>/following` | No | List following |
| POST | `/api/follow` | Yes | Follow a user |
| POST | `/api/unfollow` | Yes | Unfollow a user |
| GET | `/api/posts` | No | Global feed (paginated) |
| POST | `/api/posts` | Yes | Create a post (multipart/form-data) |
| GET | `/api/posts/following` | Yes | Following feed (paginated) |
| GET | `/api/users/<id>/posts` | No | Posts by a specific user |

Authentication is done via an `X-Session-ID` request header containing the session token issued at login.

## Development Notes

The app currently uses simple session tokens stored in localStorage on the frontend. This is acceptable for a course project, but a production application should use more secure session handling (e.g. HttpOnly cookies), stronger configuration management, and automated tests.
