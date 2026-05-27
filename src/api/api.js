export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000/api';

function normalizePost(post) {
  return {
    id: post.id,
    userId: post.author_id,
    userName: post.author_name,
    title: post.title,
    email: post.author_email,
    body: post.body,
  };
}

export async function fetchPosts(userId) {
  try {
    const url = userId
      ? `${API_BASE_URL}/users/${encodeURIComponent(userId)}/posts`
      : `${API_BASE_URL}/posts`;
    const response = await fetch(url);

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
