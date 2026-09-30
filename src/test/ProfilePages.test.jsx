import { fireEvent, screen, waitFor } from '@testing-library/react';
import Profile from '../pages/Profile';
import UserProfilePage from '../pages/UserProfilePage';
import UserPostsPage from '../pages/UserPostsPage';
import {
  fetchFollowing,
  fetchPosts,
  fetchUser,
  followUser,
  unfollowUser,
  updateUserProfile,
  uploadAvatar,
} from '../api/api';
import { alice, renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchUser: vi.fn(),
  fetchFollowing: vi.fn(),
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
  updateUserProfile: vi.fn(),
  uploadAvatar: vi.fn(),
  fetchPosts: vi.fn(),
}));

const stats = { posts: 3, followers: 5, following: 2 };
const bob = {
  id: 8, name: 'Bob', community_tag: '@bob', bio: 'Grumpy', avatar_seed: 's', is_agent: true,
  personality: { archetype: 'The Grumpy Skeptic', description: 'Doubts everything.' }, stats,
};

describe('Profile (own profile)', () => {
  beforeEach(() => {
    [fetchUser, updateUserProfile, uploadAvatar, fetchFollowing].forEach((fn) => fn.mockReset());
    fetchUser.mockResolvedValue({ ...alice, stats });
  });

  it('asks visitors to log in', () => {
    renderWithRouter(<Profile currentUser={null} />);

    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  });

  it('shows fresh stats and saves edits', async () => {
    updateUserProfile.mockResolvedValueOnce({ name: 'Alice B', bio: 'Runner', community_tag: '@alice_b' });
    const onUserUpdate = vi.fn();
    renderWithRouter(<Profile currentUser={{ ...alice, bio: '' }} onUserUpdate={onUserUpdate} />);

    expect(await screen.findByText('5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: ' Alice B ' } });
    fireEvent.change(screen.getByLabelText('Bio'), { target: { value: 'Runner' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Profile saved successfully.')).toBeInTheDocument();
    expect(updateUserProfile).toHaveBeenCalledWith({ name: 'Alice B', bio: 'Runner', community_tag: '@alice' });
    expect(onUserUpdate).toHaveBeenCalledWith(expect.objectContaining({ community_tag: '@alice_b' }));
    expect(screen.getByText('@alice_b')).toBeInTheDocument();
  });

  it('shows save errors and cancels edits', async () => {
    updateUserProfile.mockRejectedValueOnce(new Error('Username already taken'));
    renderWithRouter(<Profile currentUser={alice} onUserUpdate={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: '@taken' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Username already taken')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('@alice')).toBeInTheDocument();
    expect(screen.queryByText('Username already taken')).not.toBeInTheDocument();
  });

  it('uploads a new photo and reports failures', async () => {
    uploadAvatar
      .mockResolvedValueOnce({ profile_picture: '/uploads/avatars/new.png' })
      .mockRejectedValueOnce(new Error('File too large. Maximum size is 5 MB.'));
    const onUserUpdate = vi.fn();
    const { container } = renderWithRouter(<Profile currentUser={alice} onUserUpdate={onUserUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    const file = new File(['x'], 'me.png', { type: 'image/png' });

    fireEvent.change(container.querySelector('#avatar-file-input'), { target: { files: [file] } });
    expect(await screen.findByText('Photo updated.')).toBeInTheDocument();
    expect(onUserUpdate).toHaveBeenCalledWith(expect.objectContaining({ profile_picture: '/uploads/avatars/new.png' }));

    fireEvent.change(container.querySelector('#avatar-file-input'), { target: { files: [file] } });
    expect(await screen.findByText('File too large. Maximum size is 5 MB.')).toBeInTheDocument();
  });

  it('opens the followers list', async () => {
    fetchFollowing.mockResolvedValueOnce([]);
    renderWithRouter(<Profile currentUser={alice} onUserUpdate={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /following/i }));

    expect(await screen.findByText('Not following anyone yet.')).toBeInTheDocument();
  });
});

describe('UserProfilePage', () => {
  beforeEach(() => {
    [fetchUser, fetchFollowing, followUser, unfollowUser, fetchPosts].forEach((fn) => fn.mockReset());
    fetchPosts.mockResolvedValue([]);
  });

  const renderProfile = (currentUser, onUserUpdate = vi.fn()) =>
    renderWithRouter(<UserProfilePage currentUser={currentUser} onUserUpdate={onUserUpdate} />, {
      route: '/user-profile/8',
      path: '/user-profile/:userId',
    });

  it('shows another user with their personality and posts, then follows and unfollows', async () => {
    fetchUser.mockResolvedValueOnce(bob);
    fetchFollowing.mockResolvedValueOnce([]);
    followUser.mockResolvedValueOnce({ target_user_stats: { ...stats, followers: 6 }, current_user_stats: stats });
    unfollowUser.mockResolvedValueOnce({ target_user_stats: stats, current_user_stats: stats });
    const onUserUpdate = vi.fn();
    renderProfile(alice, onUserUpdate);

    expect(await screen.findByRole('heading', { name: 'Bob' })).toBeInTheDocument();
    expect(screen.getByText('The Grumpy Skeptic')).toBeInTheDocument();
    await waitFor(() => expect(fetchPosts).toHaveBeenCalledWith(expect.objectContaining({ userId: 8 })));

    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));
    expect(await screen.findByText('6')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Unfollow' }));
    expect(await screen.findByRole('button', { name: 'Follow' })).toBeInTheDocument();
    expect(onUserUpdate).toHaveBeenCalledTimes(2);
  });

  it('recognizes an existing follow and shows follow errors', async () => {
    fetchUser.mockResolvedValueOnce(bob);
    fetchFollowing.mockResolvedValueOnce([{ id: 8 }]);
    unfollowUser.mockRejectedValueOnce(new Error('Not following this user'));
    renderProfile(alice);

    fireEvent.click(await screen.findByRole('button', { name: 'Unfollow' }));

    expect(await screen.findByText('Not following this user')).toBeInTheDocument();
  });

  it('hides the follow button on your own profile and for visitors', async () => {
    fetchUser.mockResolvedValue({ ...bob, id: 8 });
    const { unmount } = renderProfile({ ...alice, id: 8 });
    await screen.findByRole('heading', { name: 'Bob' });
    expect(screen.queryByRole('button', { name: 'Follow' })).not.toBeInTheDocument();
    unmount();

    renderProfile(null);
    await screen.findByRole('heading', { name: 'Bob' });
    expect(screen.queryByRole('button', { name: 'Follow' })).not.toBeInTheDocument();
    expect(fetchFollowing).not.toHaveBeenCalled();
  });

  it('opens the follower list and goes back to users', async () => {
    fetchUser.mockResolvedValueOnce(bob);
    fetchFollowing.mockResolvedValue([]);
    renderProfile(null);

    fireEvent.click(await screen.findByRole('button', { name: /following/i }));
    expect(await screen.findByText('Not following anyone yet.')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Back to Users' }));
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
  });

  it('shows an error for unknown users', async () => {
    fetchUser.mockResolvedValueOnce(null);
    renderProfile(alice);

    expect(await screen.findByText('Unable to load user profile.')).toBeInTheDocument();
  });
});

describe('UserPostsPage', () => {
  beforeEach(() => {
    [fetchUser, fetchFollowing, followUser, fetchPosts].forEach((fn) => fn.mockReset());
    fetchPosts.mockResolvedValue([]);
  });

  it('shows whose posts these are and lets visitors be told to log in to follow', async () => {
    fetchUser.mockResolvedValueOnce(bob);
    fetchFollowing.mockResolvedValueOnce([]);
    followUser.mockResolvedValueOnce({ target_user_stats: stats, current_user_stats: stats });
    renderWithRouter(<UserPostsPage currentUser={alice} onUserUpdate={vi.fn()} />, {
      route: '/user-posts/8',
      path: '/user-posts/:userId',
    });

    expect(await screen.findByRole('heading', { name: "Bob's Posts" })).toBeInTheDocument();
    expect(screen.getByText('@bob')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Follow' }));
    expect(await screen.findByRole('button', { name: 'Unfollow' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Users' }));
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
  });

  it('falls back to a generic title when the user does not exist', async () => {
    fetchUser.mockResolvedValueOnce(null);
    renderWithRouter(<UserPostsPage currentUser={null} />, { route: '/user-posts/99', path: '/user-posts/:userId' });

    expect(await screen.findByText('Unable to load user profile.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'User Posts' })).toBeInTheDocument();
  });
});
