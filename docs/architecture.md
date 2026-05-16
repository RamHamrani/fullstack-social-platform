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

- Browse the home page
- View all users
- View posts for a specific user
- Sign up
- Log in
- Create a post after logging in
- View the global feed

## Backend

The backend is a Flask application organized around route blueprints:

- `routes/users.py` handles signup, login, logout, user search, and user profile data.
- `routes/posts.py` handles global feed posts and authenticated post creation.
- `db.py` handles MySQL connection settings, table creation, and optional seed logic.

## Data Model

Core tables:

- `users`: stores name, email, and hashed password
- `sessions`: stores one active session token per user
- `posts`: stores title/body content linked to an author

## Development Notes

The app currently uses simple session tokens stored in local storage on the frontend. This is acceptable for a course project, but a production application should use more secure session handling, stronger configuration management, and automated tests.
