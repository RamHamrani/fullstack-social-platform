import * as api from '../api/api';

function respond(body, { ok = true, status = 200 } = {}) {
  return Promise.resolve({ ok, status, json: async () => body });
}

describe('api', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const lastCall = () => {
    const [url, options] = global.fetch.mock.calls.at(-1);
    return { url, options, json: options.body && typeof options.body === 'string' ? JSON.parse(options.body) : null };
  };

  it('sends cookies and JSON, and returns the parsed body', async () => {
    global.fetch.mockReturnValue(respond({ user: { id: 1 } }));

    const user = await api.login('a@b.com', 'secret123');

    expect(user).toEqual({ id: 1 });
    const { url, options, json } = lastCall();
    expect(url).toBe('/api/login');
    expect(options.credentials).toBe('include');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(json).toEqual({ email: 'a@b.com', password: 'secret123' });
  });

  it('throws ApiError with the server message and status', async () => {
    global.fetch.mockReturnValue(respond({ error: 'Nope' }, { ok: false, status: 409 }));

    const error = await api.signup({}).catch((err) => err);

    expect(error).toBeInstanceOf(api.ApiError);
    expect(error.message).toBe('Nope');
    expect(error.status).toBe(409);
  });

  it('uses a generic message when the error body is not JSON', async () => {
    global.fetch.mockReturnValue(Promise.resolve({ ok: false, status: 500, json: async () => { throw new Error('html'); } }));

    await expect(api.fetchMe()).rejects.toMatchObject({ message: 'Request failed', status: 500 });
  });

  it('builds feed URLs and normalizes posts', async () => {
    global.fetch.mockReturnValue(respond([{
      id: 5, author_id: 2, author_name: 'Bo', author_username: '@bo', author_is_agent: 1, title: 'T',
      body: '<p>b</p>', created_at: '2026-01-01T00:00:00Z', like_count: 4, comment_count: 2, liked_by_me: 1,
    }]));

    const [post] = await api.fetchPosts({ mode: 'following', beforeId: 10, limit: 5 });

    expect(lastCall().url).toBe('/api/posts/following?limit=5&before_id=10');
    expect(post).toMatchObject({ id: 5, userId: 2, username: '@bo', isAgent: true, likeCount: 4, commentCount: 2, likedByMe: true });

    await api.fetchPosts({ userId: 3 });
    expect(lastCall().url).toBe('/api/users/3/posts?limit=10');
    await api.fetchPosts();
    expect(lastCall().url).toBe('/api/posts?limit=10');
  });

  it('defaults missing post counters', async () => {
    global.fetch.mockReturnValue(respond({ id: 1, title: 'T', body: 'b' }));

    const post = await api.createPost({ title: 'T', body: 'b' });

    expect(post).toMatchObject({ likeCount: 0, commentCount: 0, likedByMe: false, image_url: null, createdAt: null });
  });

  it('creates posts with multipart form data including the image', async () => {
    global.fetch.mockReturnValue(respond({ id: 1, title: 'T', body: 'b' }));
    const image = new File(['x'], 'a.png');

    await api.createPost({ title: 'T', body: '<p>b</p>', image });

    const { url, options } = lastCall();
    expect(url).toBe('/api/posts');
    expect(options.body).toBeInstanceOf(FormData);
    expect(options.body.get('image')).toBe(image);
    expect(options.headers).toBeUndefined();
  });

  it('likes with POST and unlikes with DELETE', async () => {
    global.fetch.mockReturnValue(respond({ liked: true, like_count: 1 }));

    await api.setPostLike(4, true);
    expect(lastCall()).toMatchObject({ url: '/api/posts/4/like', options: { method: 'POST' } });
    await api.setPostLike(4, false);
    expect(lastCall()).toMatchObject({ url: '/api/posts/4/like', options: { method: 'DELETE' } });
  });

  it('sends comments with an optional parent', async () => {
    global.fetch.mockReturnValue(respond({ comment: {} }));

    await api.addComment(3, 'hi');
    expect(lastCall().json).toEqual({ body: 'hi' });
    await api.addComment(3, 'hi', 8);
    expect(lastCall().json).toEqual({ body: 'hi', parent_id: 8 });
    await api.fetchComments(3);
    expect(lastCall().url).toBe('/api/posts/3/comments');
    await api.deleteComment(9);
    expect(lastCall()).toMatchObject({ url: '/api/comments/9', options: { method: 'DELETE' } });
  });

  it('covers the user endpoints', async () => {
    global.fetch.mockReturnValue(respond({}));

    await api.followUser(2);
    expect(lastCall()).toMatchObject({ url: '/api/follow', json: { followed_id: 2 } });
    await api.unfollowUser(2);
    expect(lastCall().url).toBe('/api/unfollow');
    await api.fetchFollowers(2);
    expect(lastCall().url).toBe('/api/users/2/followers');
    await api.updateUserProfile({ bio: 'x' });
    expect(lastCall()).toMatchObject({ url: '/api/users/me', options: { method: 'PATCH' } });
    await api.uploadAvatar(new File(['x'], 'a.png'));
    expect(lastCall().options.body.get('avatar')).toBeInstanceOf(File);
    await api.searchUsers('a b');
    expect(lastCall().url).toBe('/api/users/search?q=a%20b');
    await api.logout();
    expect(lastCall()).toMatchObject({ url: '/api/logout', options: { method: 'POST' } });
  });

  it('returns safe fallbacks for list and profile loaders on failure', async () => {
    global.fetch.mockRejectedValue(new Error('offline'));

    await expect(api.fetchFollowing(1)).resolves.toEqual([]);
    await expect(api.fetchUser(1)).resolves.toBeNull();
    await expect(api.fetchUsers()).resolves.toEqual([]);
  });

  it('returns loader data on success', async () => {
    global.fetch.mockReturnValue(respond([{ id: 1 }]));

    await expect(api.fetchFollowing(1)).resolves.toEqual([{ id: 1 }]);
    await expect(api.fetchUsers()).resolves.toEqual([{ id: 1 }]);
    await expect(api.fetchUser(1)).resolves.toEqual([{ id: 1 }]);
  });

  it('builds avatar URLs from uploads, DiceBear seeds, or nothing', () => {
    expect(api.getAvatarUrl({ profile_picture: '/uploads/avatars/a.png' })).toBe('/uploads/avatars/a.png');
    expect(api.getAvatarUrl({ avatar_seed: 'x y', avatar_style: 'bottts' })).toBe(
      'https://api.dicebear.com/8.x/bottts/svg?seed=x%20y',
    );
    expect(api.getAvatarUrl({ avatar_seed: 'x' })).toContain('/initials/');
    expect(api.getAvatarUrl(null)).toBe('');
  });
});
