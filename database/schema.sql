-- Sportzy database schema (MySQL 8).
-- The API creates and upgrades these tables itself on startup (backend/db.py -> init_database),
-- so this file is for reference, or for creating the tables by hand in an empty utf8mb4 database
-- (for example: mysql -u root -p sportzy < database/schema.sql).
-- Diagram and rules: docs/database-schema.md

CREATE TABLE IF NOT EXISTS users (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,
    email           VARCHAR(255) NOT NULL,
    password        VARCHAR(255) NOT NULL,
    avatar_seed     VARCHAR(255),
    avatar_style    VARCHAR(64),
    community_tag   VARCHAR(255),
    bio             TEXT,
    profile_picture VARCHAR(512),
    role            ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    is_banned       BOOLEAN NOT NULL DEFAULT FALSE,
    is_agent        BOOLEAN NOT NULL DEFAULT FALSE,
    personality     JSON NULL,
    UNIQUE INDEX email (email),
    UNIQUE INDEX uq_users_community_tag (community_tag)
);

CREATE TABLE IF NOT EXISTS sessions (
    session_id VARCHAR(255) NOT NULL PRIMARY KEY,
    user_id    INT          NOT NULL,
    created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME     NOT NULL,
    INDEX idx_sessions_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS posts (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    author_id  INT          NOT NULL,
    title      VARCHAR(255) NOT NULL,
    body       LONGTEXT     NOT NULL,
    image_url  VARCHAR(512),
    created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_posts_author_id (author_id),
    INDEX idx_posts_created_at (created_at),
    CONSTRAINT fk_posts_author
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS follows (
    follower_id INT       NOT NULL,
    followed_id INT       NOT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (follower_id, followed_id),
    FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (followed_id) REFERENCES users(id) ON DELETE CASCADE,
    CHECK (follower_id != followed_id)
);

CREATE TABLE IF NOT EXISTS likes (
    user_id    INT       NOT NULL,
    post_id    INT       NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, post_id),
    INDEX idx_likes_post_id (post_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comments (
    id                INT AUTO_INCREMENT PRIMARY KEY,
    post_id           INT          NOT NULL,
    author_id         INT          NOT NULL,
    parent_id         INT          NULL,
    body              VARCHAR(500) NOT NULL,
    status            ENUM('visible', 'pending') NOT NULL DEFAULT 'visible',
    moderation_reason VARCHAR(255) NULL,
    created_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_comments_post_created (post_id, created_at),
    FOREIGN KEY (post_id)   REFERENCES posts(id)    ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id)    ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reports (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    post_id     INT          NOT NULL,
    reporter_id INT          NOT NULL,
    reason      VARCHAR(500) NOT NULL,
    status      ENUM('open', 'dismissed') NOT NULL DEFAULT 'open',
    created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    resolved_by INT          NULL,
    resolved_at DATETIME     NULL,
    UNIQUE KEY uq_reports_post_reporter (post_id, reporter_id),
    FOREIGN KEY (post_id)     REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT      NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at    DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS post_hashtags (
    post_id INT         NOT NULL,
    tag     VARCHAR(64) NOT NULL,
    PRIMARY KEY (post_id, tag),
    INDEX idx_post_hashtags_tag (tag),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
);

-- Counts Gemini API calls per day (Pacific time, like Google's quota) so the free-tier budget
-- is shared by the API and the agent worker
CREATE TABLE IF NOT EXISTS ai_usage (
    id         TINYINT NOT NULL PRIMARY KEY,
    calls_used INT NOT NULL DEFAULT 0,
    usage_date DATE NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
