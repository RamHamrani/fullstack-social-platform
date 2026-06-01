export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000/api';
export const BACKEND_BASE_URL = API_BASE_URL.replace(/\/api$/, '');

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
    title: post.title,
    email: post.author_email,
    avatar_seed: post.avatar_seed,
    avatar_style: post.avatar_style,
    profile_picture: post.profile_picture || null,
    body: post.body,
    image_url: post.image_url || null,
    createdAt: post.created_at || post.createdAt || null,
  };
}

export async function fetchPosts(userId, page = 1, limit = 10, mode = 'global', sessionId = null) {
  try {
    const offset = (Math.max(page, 1) - 1) * limit;

    let baseUrl;
    if (userId) {
      baseUrl = `${API_BASE_URL}/users/${encodeURIComponent(userId)}/posts`;
    } else if (mode === 'following') {
      baseUrl = `${API_BASE_URL}/posts/following`;
    } else {
      baseUrl = `${API_BASE_URL}/posts`;
    }

    const url = `${baseUrl}?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`;

    const headers = {};
    if (sessionId) headers['X-Session-ID'] = sessionId;

    const response = await fetch(url, { headers });

    if (!response.ok) {
      throw new Error('Failed to fetch posts');
    }

    const posts = await response.json();
    return posts.map(normalizePost);
  } catch (error) {
    console.error('Error fetching posts:', error);
    return [];
  }
}

export async function followUser(sessionId, followedId) {
  try {
    const response = await fetch(`${API_BASE_URL}/follow`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-ID': sessionId,
      },
      body: JSON.stringify({ followed_id: followedId }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      const message = errorBody?.error || 'Failed to follow user';
      throw new Error(message);
    }

    return await response.json();
  } catch (error) {
    console.error('Error following user:', error);
    throw error;
  }
}

export async function unfollowUser(sessionId, followedId) {
  try {
    const response = await fetch(`${API_BASE_URL}/unfollow`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-ID': sessionId,
      },
      body: JSON.stringify({ followed_id: followedId }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      const message = errorBody?.error || 'Failed to unfollow user';
      throw new Error(message);
    }

    return await response.json();
  } catch (error) {
    console.error('Error unfollowing user:', error);
    throw error;
  }
}

export async function fetchFollowing(userId) {
  try {
    const response = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}/following`);

    if (!response.ok) {
      throw new Error('Failed to fetch following list');
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching following list:', error);
    return [];
  }
}

export async function fetchUser(userId) {
  try {
    const response = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}`);

    if (!response.ok) {
      throw new Error('Failed to fetch user');
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching user:', error);
    return null;
  }
}

export async function updateUserProfile(sessionId, updates) {
  try {
    const response = await fetch(`${API_BASE_URL}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-ID': sessionId,
      },
      body: JSON.stringify(updates),
    });

    if (!response.ok) {
      throw new Error('Failed to update profile');
    }

    return await response.json();
  } catch (error) {
    console.error('Error updating profile:', error);
    throw error;
  }
}

export async function uploadAvatar(sessionId, file) {
  const formData = new FormData();
  formData.append('avatar', file);

  const response = await fetch(`${API_BASE_URL}/users/me/avatar`, {
    method: 'POST',
    headers: { 'X-Session-ID': sessionId },
    body: formData,
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || 'Failed to upload avatar');
  }

  return response.json();
}

export async function fetchUsers() {
  try {
    const response = await fetch(`${API_BASE_URL}/users`);

    if (!response.ok) {
      throw new Error('Failed to fetch users');
    }

    return response.json();
  } catch (error) {
    console.error('Error fetching users:', error);
    return [];
  }
}
