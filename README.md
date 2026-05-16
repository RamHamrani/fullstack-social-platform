# Full-Stack Social Platform

A course project turned portfolio project: a small social/profile application with a React frontend, Flask API, MySQL database, user authentication, and post creation.

The app lets users sign up, log in, browse users, view posts, and create authenticated posts in a shared feed.

## Features

- User signup and login with hashed passwords
- Session-based authenticated post creation
- Global feed ordered by newest posts
- User directory with post counts
- User-specific post pages
- React Router navigation
- Flask REST API with MySQL persistence
- Database initialization for local development

## Tech Stack

**Frontend:** React, Vite, React Router, Material UI  
**Backend:** Python, Flask, Flask-CORS  
**Database:** MySQL  
**Other:** bcrypt, mysql-connector-python, python-dotenv

## Project Structure

```text
.
|-- backend/
|   |-- app.py
|   |-- db.py
|   |-- requirements.txt
|   `-- routes/
|       |-- posts.py
|       `-- users.py
|-- public/
|-- src/
|   |-- api/
|   |-- components/
|   |-- pages/
|   |-- App.jsx
|   `-- main.jsx
|-- .env.example
|-- package.json
`-- README.md
```

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/RamHamrani/Project-4---FullStack.git
cd Project-4---FullStack
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Install backend dependencies

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
cd ..
```

### 4. Configure environment variables

Copy `.env.example` to `.env` and update the values for your local MySQL setup.

```bash
copy .env.example .env
```

The backend creates the configured database and tables when it starts.

## Usage

Start the Flask API:

```bash
cd backend
python app.py
```

Start the React frontend in a second terminal:

```bash
npm run dev
```

Open:

```text
http://127.0.0.1:5173
```

API status endpoint:

```text
http://127.0.0.1:5000
```

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/signup` | Create a user account |
| `POST` | `/api/login` | Log in and create a session |
| `POST` | `/api/logout` | Delete a session |
| `GET` | `/api/users` | List users with post counts |
| `GET` | `/api/users/search?q=` | Search users |
| `GET` | `/api/posts` | List global feed posts |
| `POST` | `/api/posts` | Create an authenticated post |
| `GET` | `/api/users/<id>/posts` | List posts by one user |

## Screenshots

Screenshots and a short demo GIF will be added before making this repository public.

## Current Status

This project is being cleaned up from a full-stack course assignment into a portfolio-ready repository. The main next steps are:

- Add screenshots and a short demo
- Add backend tests for auth and posts
- Move frontend API base URL into an environment variable
- Improve production deployment instructions
- Rename the repository to `fullstack-social-platform`

## License

MIT License. See [LICENSE](LICENSE) for details.
