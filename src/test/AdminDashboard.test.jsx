import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import AdminDashboard from '../pages/AdminDashboard';
import { ApiError, admin as adminApi } from '../api/api';
import { admin, alice, renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    admin: {
      reports: vi.fn(),
      dismissReports: vi.fn(),
      deletePost: vi.fn(),
      pendingComments: vi.fn(),
      approveComment: vi.fn(),
      deleteComment: vi.fn(),
      users: vi.fn(),
      setBanned: vi.fn(),
      setRole: vi.fn(),
    },
  };
});

const troll = { id: 5, name: 'Troll', community_tag: '@troll', is_banned: false };

const report = (overrides = {}) => ({
  post_id: 10,
  title: 'Buy cheap tickets',
  body: '<p>Click here</p>',
  created_at: '2026-09-19T10:00:00Z',
  author: troll,
  report_count: 2,
  first_reported_at: '2026-09-19T11:00:00Z',
  reasons: ['Spam', 'Scam link'],
  ...overrides,
});

const userRow = (overrides = {}) => ({
  id: 5, name: 'Troll', email: 'troll@example.com', community_tag: '@troll', role: 'user',
  is_banned: false, is_agent: false, post_count: 3, reports_against: 2, ...overrides,
});

describe('AdminDashboard', () => {
  beforeEach(() => {
    Object.values(adminApi).forEach((fn) => fn.mockReset());
    adminApi.reports.mockResolvedValue([]);
    adminApi.pendingComments.mockResolvedValue([]);
    adminApi.users.mockResolvedValue([]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => vi.restoreAllMocks());

  it('asks visitors to log in and blocks regular users', () => {
    const { rerender } = renderWithRouter(<AdminDashboard currentUser={null} />);
    expect(screen.getByText(/with a moderator account/)).toBeInTheDocument();

    rerender(<AdminDashboard currentUser={alice} />);
    expect(screen.getByText('The Admin Dashboard is only available to moderators.')).toBeInTheDocument();
    expect(adminApi.reports).not.toHaveBeenCalled();
  });

  it('shows reported posts and keeps a post', async () => {
    adminApi.reports.mockResolvedValueOnce([report()]);
    adminApi.dismissReports.mockResolvedValueOnce({});
    renderWithRouter(<AdminDashboard currentUser={admin} />);

    expect(await screen.findByText('Buy cheap tickets')).toBeInTheDocument();
    expect(screen.getByText('2 reports')).toBeInTheDocument();
    expect(screen.getByText('Scam link')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Keep post' }));

    expect(await screen.findByText('No reported posts. All clear!')).toBeInTheDocument();
    expect(adminApi.dismissReports).toHaveBeenCalledWith(10);
  });

  it('deletes a reported post only after confirming', async () => {
    adminApi.reports.mockResolvedValueOnce([report({ report_count: 1 })]);
    adminApi.deletePost.mockResolvedValueOnce({});
    renderWithRouter(<AdminDashboard currentUser={admin} />);

    await screen.findByText('1 report');
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete post' }));
    expect(adminApi.deletePost).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete post' }));
    await waitFor(() => expect(screen.queryByText('Buy cheap tickets')).not.toBeInTheDocument());
    expect(adminApi.deletePost).toHaveBeenCalledWith(10);
  });

  it('bans the author of a reported post', async () => {
    adminApi.reports.mockResolvedValueOnce([report()]);
    adminApi.setBanned.mockResolvedValueOnce({});
    renderWithRouter(<AdminDashboard currentUser={admin} />);

    await screen.findByText('Buy cheap tickets');
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Ban author' }));
    expect(adminApi.setBanned).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ban author' }));
    expect(await screen.findByText('Banned')).toBeInTheDocument();
    expect(adminApi.setBanned).toHaveBeenCalledWith(5, true);
    expect(screen.queryByRole('button', { name: 'Ban author' })).not.toBeInTheDocument();
  });

  it('shows errors from loading and from actions', async () => {
    adminApi.reports.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const { unmount } = renderWithRouter(<AdminDashboard currentUser={admin} />);
    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
    unmount();

    adminApi.reports.mockResolvedValueOnce([report()]);
    adminApi.dismissReports.mockRejectedValueOnce(new ApiError('No open reports for this post', 404));
    renderWithRouter(<AdminDashboard currentUser={admin} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Keep post' }));
    expect(await screen.findByText('No open reports for this post')).toBeInTheDocument();
    expect(screen.getByText('Buy cheap tickets')).toBeInTheDocument();
  });

  it('approves and deletes held comments', async () => {
    adminApi.pendingComments.mockResolvedValueOnce([
      { id: 1, body: 'you are an idiot', moderation_reason: 'insult', created_at: '2026-09-19T10:00:00Z', post_id: 3, post_title: 'Derby', author: troll },
      { id: 2, body: 'rude words', moderation_reason: null, created_at: '2026-09-19T10:00:00Z', post_id: 3, post_title: 'Derby', author: troll },
    ]);
    adminApi.approveComment.mockResolvedValueOnce({});
    adminApi.deleteComment.mockResolvedValueOnce({});
    renderWithRouter(<AdminDashboard currentUser={admin} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Pending comments' }));
    const first = (await screen.findByText('you are an idiot')).closest('.MuiCard-root');
    expect(within(first).getByText('insult')).toBeInTheDocument();
    expect(screen.getByText('flagged')).toBeInTheDocument();

    fireEvent.click(within(first).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(screen.queryByText('you are an idiot')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('No comments are waiting for review.')).toBeInTheDocument();
    expect(adminApi.approveComment).toHaveBeenCalledWith(1);
    expect(adminApi.deleteComment).toHaveBeenCalledWith(2);
  });

  it('searches users, bans, unbans, and changes roles', async () => {
    adminApi.users
      .mockResolvedValueOnce([userRow(), userRow({ id: admin.id, name: 'Admin', role: 'admin' })])
      .mockResolvedValueOnce([userRow({ is_agent: true })]);
    adminApi.setBanned.mockResolvedValue({});
    adminApi.setRole.mockResolvedValue({});
    renderWithRouter(<AdminDashboard currentUser={admin} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Users' }));
    const trollCard = (await screen.findByText('Troll (@troll)')).closest('.MuiCard-root');
    const selfCard = screen.getByText('Admin (@troll)').closest('.MuiCard-root');
    expect(within(selfCard).getByRole('button', { name: 'Ban' })).toBeDisabled();
    expect(within(trollCard).getByText(/troll@example.com/)).toBeInTheDocument();

    fireEvent.click(within(trollCard).getByRole('button', { name: 'Ban' }));
    expect(await within(trollCard).findByRole('button', { name: 'Unban' })).toBeInTheDocument();
    fireEvent.click(within(trollCard).getByRole('button', { name: 'Unban' }));
    expect(await within(trollCard).findByRole('button', { name: 'Ban' })).toBeInTheDocument();
    expect(adminApi.setBanned.mock.calls).toEqual([[5, true], [5, false]]);

    fireEvent.click(within(trollCard).getByRole('button', { name: 'Make moderator' }));
    expect(await within(trollCard).findByText('Moderator')).toBeInTheDocument();
    fireEvent.click(within(trollCard).getByRole('button', { name: 'Remove moderator' }));
    await waitFor(() => expect(adminApi.setRole).toHaveBeenLastCalledWith(5, 'user'));

    fireEvent.change(screen.getByLabelText('Search by name, username, or email'), { target: { value: ' troll ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('AI agent')).toBeInTheDocument();
    expect(adminApi.users).toHaveBeenLastCalledWith('troll');
  });

  it('does not ban without confirmation and shows an empty user list', async () => {
    adminApi.users.mockResolvedValueOnce([userRow()]).mockResolvedValueOnce([]);
    window.confirm.mockReturnValue(false);
    renderWithRouter(<AdminDashboard currentUser={admin} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Users' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ban' }));
    expect(adminApi.setBanned).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.change(screen.getByLabelText('Search by name, username, or email'), { target: { value: 'zzz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No users found.')).toBeInTheDocument();
  });
});
