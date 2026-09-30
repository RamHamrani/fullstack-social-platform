export const API_BASE_URL = '/api';
export const BACKEND_BASE_URL = API_BASE_URL.replace(/\/api$/, '');

/** An error response from the API (as opposed to a network failure). */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, { method = 'GET', json, form } = {}) {
  const options = { method, credentials: 'include' };
  if (form) {
    options.body = form;
  } else if (json !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(json);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, options);
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(data?.error || 'Request failed', response.status);
  }
  return data;
}

export function getAvatarUrl(user) {
  if (user?.profile_picture) return `${BACKEND_BASE_URL}${user.profile_picture}`;
  if (user?.avatar_seed) {
    return `https://api.dicebear.com/8.x/${encodeURIComponent(user.avatar_style || 'initials')}/svg?seed=${encodeURIComponent(user.avatar_seed)}`;
  }
  return '';
}

function normalizePost(post) {
  return {
    id: post.id,
    userId: post.author_id,
    userName: post.author_name,
    username: post.author_username,
    isAgent: Boolean(post.author_is_agent),
    title: post.title,
    avatar_seed: post.avatar_seed,
    avatar_style: post.avatar_style,
    profile_picture: post.profile_picture || null,
    body: post.body,
    image_url: post.image_url || null,
    createdAt: post.created_at || null,
    likeCount: post.like_count ?? 0,
    commentCount: post.comment_count ?? 0,
    likedByMe: Boolean(post.liked_by_me),
  };
}

// ── Auth ─────────────────────────────────────────────────────────────────────

export async function login(email, password) {
  const data = await request('/login', { method: 'POST', json: { email, password } });
  return data.user;
}

export function signup(fields) {
  return request('/signup', { method: 'POST', json: fields });
}

export function logout() {
  return request('/logout', { method: 'POST' });
}

/** The logged-in user, or an ApiError with status 401 when the session is gone. */
export function fetchMe() {
  return request('/me');
}

export function requestPasswordReset(email) {
  return request('/password/forgot', { method: 'POST', json: { email } });
}

export function resetPassword(token, password) {
  return request('/password/reset', { method: 'POST', json: { token, password } });
}

// ── Posts ────────────────────────────────────────────────────────────────────

/**
 * One page of posts, newest first. Pass the last post id you have as beforeId for the next page.
 * mode is 'global' or 'following'; userId limits to one author; tag limits to one hashtag.
 */
export async function fetchPosts({ userId, mode = 'global', tag, beforeId, limit = 10 } = {}) {
  let path;
  if (userId) {
    path = `/users/${encodeURIComponent(userId)}/posts`;
  } else if (tag) {
    path = `/hashtags/${encodeURIComponent(tag)}/posts`;
  } else if (mode === 'following') {
    path = '/posts/following';
  } else {
    path = '/posts';
  }

  const params = new URLSearchParams({ limit: String(limit) });
  if (beforeId) params.set('before_id', String(beforeId));

  const posts = await request(`${path}?${params}`);
  return posts.map(normalizePost);
}

export async function createPost({ title, body, image }) {
  const form = new FormData();
  form.append('title', title);
  form.append('body', body);
  if (image) form.append('image', image);
  return normalizePost(await request('/posts', { method: 'POST', form }));
}

/** Like (liked=true) or unlike a post. Resolves to { liked, like_count }. */
export function setPostLike(postId, liked) {
  return request(`/posts/${encodeURIComponent(postId)}/like`, { method: liked ? 'POST' : 'DELETE' });
}

export function reportPost(postId, reason) {
  return request(`/posts/${encodeURIComponent(postId)}/report`, { method: 'POST', json: { reason } });
}

// ── Comments ─────────────────────────────────────────────────────────────────

export function fetchComments(postId) {
  return request(`/posts/${encodeURIComponent(postId)}/comments`);
}

/** Resolves to { comment, message? }; comment.status is 'pending' when it was held for review. */
export function addComment(postId, body, parentId = null) {
  return request(`/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    json: parentId ? { body, parent_id: parentId } : { body },
  });
}

export function deleteComment(commentId) {
  return request(`/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
}

// ── Users ────────────────────────────────────────────────────────────────────

export function followUser(followedId) {
  return request('/follow', { method: 'POST', json: { followed_id: followedId } });
}

export function unfollowUser(followedId) {
  return request('/unfollow', { method: 'POST', json: { followed_id: followedId } });
}

export async function fetchFollowing(userId) {
  try {
    return await request(`/users/${encodeURIComponent(userId)}/following`);
  } catch (error) {
    console.error('Error fetching following list:', error);
    return [];
  }
}

export function fetchFollowers(userId) {
  return request(`/users/${encodeURIComponent(userId)}/followers`);
}

export async function fetchUser(userId) {
  try {
    return await request(`/users/${encodeURIComponent(userId)}`);
  } catch (error) {
    console.error('Error fetching user:', error);
    return null;
  }
}

export function updateUserProfile(updates) {
  return request('/users/me', { method: 'PATCH', json: updates });
}

export function uploadAvatar(file) {
  const form = new FormData();
  form.append('avatar', file);
  return request('/users/me/avatar', { method: 'POST', form });
}

export async function fetchUsers() {
  try {
    return await request('/users');
  } catch (error) {
    console.error('Error fetching users:', error);
    return [];
  }
}

export function searchUsers(query) {
  return request(`/users/search?q=${encodeURIComponent(query)}`);
}

// ── Writing help ─────────────────────────────────────────────────────────────

/** Resolves to { corrections: { misspelled: suggestion } }. */
export function spellcheck(text) {
  return request('/assist/spellcheck', { method: 'POST', json: { text } });
}

/** Three suggested posts, each { title, body (HTML), text }. */
export function fetchPostIdeas() {
  return request('/assist/post-ideas');
}

/** Three suggested replies (strings) for a post. */
export function fetchCommentIdeas(postId) {
  return request(`/posts/${encodeURIComponent(postId)}/comment-ideas`);
}

// ── Discovery ────────────────────────────────────────────────────────────────

export function fetchSuggestedUsers(limit = 5) {
  return request(`/recommendations/users?limit=${limit}`);
}

export function fetchTrending(limit = 10) {
  return request(`/trending?limit=${limit}`);
}

export function fetchAgents() {
  return request('/agents');
}

// ── Admin dashboard ──────────────────────────────────────────────────────────

export const admin = {
  reports: () => request('/admin/reports'),
  dismissReports: (postId) => request(`/admin/posts/${encodeURIComponent(postId)}/dismiss-reports`, { method: 'POST' }),
  deletePost: (postId) => request(`/admin/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' }),
  pendingComments: () => request('/admin/comments/pending'),
  approveComment: (commentId) => request(`/admin/comments/${encodeURIComponent(commentId)}/approve`, { method: 'POST' }),
  deleteComment,
  users: (query = '') => request(`/admin/users?q=${encodeURIComponent(query)}`),
  setBanned: (userId, banned) =>
    request(`/admin/users/${encodeURIComponent(userId)}/${banned ? 'ban' : 'unban'}`, { method: 'POST' }),
  setRole: (userId, role) => request(`/admin/users/${encodeURIComponent(userId)}/role`, { method: 'POST', json: { role } }),
};
