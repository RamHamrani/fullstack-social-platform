import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import UsersPage from '../pages/UsersPage';
import { fetchFollowing, fetchUsers, followUser, searchUsers, unfollowUser } from '../api/api';
import { alice, renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchUsers: vi.fn(),
  fetchFollowing: vi.fn(),
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
  searchUsers: vi.fn(),
}));

const person = (id, name, overrides = {}) => ({
  id, name, community_tag: `@${name.toLowerCase()}`, avatar_seed: 's', postsCount: id, is_agent: false, ...overrides,
});

const rowFor = (name) => screen.getByText(name).closest('tr');

describe('UsersPage', () => {
  beforeEach(() => {
    vi.useRealTimers();
    [fetchUsers, fetchFollowing, followUser, unfollowUser, searchUsers].forEach((fn) => fn.mockReset());
    fetchFollowing.mockResolvedValue([]);
  });

  it('lists users with post counts and pages through them', async () => {
    fetchUsers.mockResolvedValueOnce(Array.from({ length: 12 }, (_, i) => person(i + 1, `User${i + 1}`)));
    renderWithRouter(<UsersPage currentUser={null} />);

    expect(await screen.findByText('User1')).toBeInTheDocument();
    expect(screen.queryByText('User11')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load More' }));
    expect(screen.getByText('User11')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Follow' })).not.toBeInTheDocument();
  });

  it('shows an error when users cannot be loaded', async () => {
    fetchUsers.mockResolvedValueOnce([]);
    renderWithRouter(<UsersPage currentUser={alice} />);

    expect(await screen.findByText('Could not load users. Please try again later.')).toBeInTheDocument();
  });

  it('follows and unfollows, updating the viewer’s stats', async () => {
    fetchUsers.mockResolvedValueOnce([person(1, 'Ann'), person(2, 'Ben', { is_agent: true }), { ...alice, postsCount: 0 }]);
    fetchFollowing.mockResolvedValueOnce([{ id: 2 }]);
    followUser.mockResolvedValueOnce({ current_user_stats: { following: 2 } });
    unfollowUser.mockResolvedValueOnce({ current_user_stats: { following: 1 } });
    const onUserUpdate = vi.fn();
    renderWithRouter(<UsersPage currentUser={alice} onUserUpdate={onUserUpdate} />);

    await screen.findByText('Ann');
    expect(within(rowFor('Ben')).getByText('AI agent')).toBeInTheDocument();
    expect(within(rowFor('Alice')).queryByRole('button')).not.toBeInTheDocument();

    fireEvent.click(await within(rowFor('Ben')).findByRole('button', { name: 'Unfollow' }));
    expect(await within(rowFor('Ben')).findByRole('button', { name: 'Follow' })).toBeInTheDocument();
    fireEvent.click(within(rowFor('Ann')).getByRole('button', { name: 'Follow' }));
    expect(await within(rowFor('Ann')).findByRole('button', { name: 'Unfollow' })).toBeInTheDocument();

    expect(onUserUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ stats: { following: 2 } }));
  });

  it('shows follow errors', async () => {
    fetchUsers.mockResolvedValueOnce([person(1, 'Ann')]);
    followUser.mockRejectedValueOnce(new Error('Already following this user'));
    renderWithRouter(<UsersPage currentUser={alice} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Follow' }));

    expect(await screen.findByText('Already following this user')).toBeInTheDocument();
  });

  it('searches the server after the user stops typing', async () => {
    fetchUsers.mockResolvedValueOnce([person(1, 'Ann'), person(2, 'Ben')]);
    searchUsers.mockResolvedValueOnce([person(2, 'Ben')]).mockResolvedValueOnce([]);
    renderWithRouter(<UsersPage currentUser={null} />);
    await screen.findByText('Ann');
    vi.useFakeTimers();

    fireEvent.change(screen.getByLabelText('Search users by username or name'), { target: { value: 'be' } });
    fireEvent.change(screen.getByLabelText('Search users by username or name'), { target: { value: 'ben' } });
    await act(async () => vi.advanceTimersByTimeAsync(300));

    expect(searchUsers).toHaveBeenCalledTimes(1);
    expect(searchUsers).toHaveBeenCalledWith('ben');
    expect(screen.queryByText('Ann')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search users by username or name'), { target: { value: 'zzz' } });
    await act(async () => vi.advanceTimersByTimeAsync(300));
    expect(screen.getByText('No users match “zzz”.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search users by username or name'), { target: { value: '' } });
    expect(screen.getByText('Ann')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('reports failed searches', async () => {
    fetchUsers.mockResolvedValueOnce([person(1, 'Ann')]);
    searchUsers.mockRejectedValueOnce(new Error('down'));
    renderWithRouter(<UsersPage currentUser={null} />);
    await screen.findByText('Ann');

    fireEvent.change(screen.getByLabelText('Search users by username or name'), { target: { value: 'a' } });

    expect(await screen.findByText('Search failed. Please try again.', {}, { timeout: 2000 })).toBeInTheDocument();
  });

  it('opens a profile when a user row is clicked', async () => {
    fetchUsers.mockResolvedValueOnce([person(1, 'Ann')]);
    renderWithRouter(<UsersPage currentUser={null} />, { path: '/' });

    fireEvent.click(await screen.findByText('Ann'));

    await waitFor(() => expect(screen.getByText('Navigated away')).toBeInTheDocument());
  });
});
