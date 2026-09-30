import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import TopBar from '../components/TopBar';
import BottomNav from '../components/BottomNav';
import App from '../App';
import { fetchMe, fetchPosts, fetchSuggestedUsers, fetchTrending, logout } from '../api/api';
import { admin, alice } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchMe: vi.fn(),
  logout: vi.fn(),
  fetchPosts: vi.fn(),
  fetchTrending: vi.fn(),
  fetchSuggestedUsers: vi.fn(),
}));

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderAt(ui, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      {ui}
      <Where />
    </MemoryRouter>,
  );
}

describe('TopBar', () => {
  it('shows navigation icons and a login button for visitors', () => {
    renderAt(<TopBar currentUser={null} onLogout={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Discover' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/community');
    expect(screen.queryByRole('button', { name: '+ New Post' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Admin Dashboard' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/login');
  });

  it('marks the current page and lets members post, visit their profile, and log out', () => {
    const onLogout = vi.fn();
    renderAt(<TopBar currentUser={alice} onLogout={onLogout} />, '/users');

    expect(screen.getByRole('button', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('@alice')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+ New Post' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/new-post');
    fireEvent.click(screen.getByText('Sportzy'));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(onLogout).toHaveBeenCalled();
  });

  it('shows the Admin Dashboard link only to admins', () => {
    renderAt(<TopBar currentUser={admin} onLogout={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Admin Dashboard' }));

    expect(screen.getByTestId('where')).toHaveTextContent('/admin');
  });
});

describe('BottomNav', () => {
  it('navigates between sections and hides posting from visitors', () => {
    const { unmount } = renderAt(<BottomNav currentUser={null} />, '/community');
    expect(screen.queryByRole('button', { name: 'Post' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discover' })).toHaveClass('Mui-selected');
    unmount();

    renderAt(<BottomNav currentUser={alice} />, '/somewhere-else');
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/new-post');
  });
});

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    fetchMe.mockReset();
    logout.mockReset();
    fetchPosts.mockResolvedValue([]);
    fetchTrending.mockResolvedValue([]);
    fetchSuggestedUsers.mockResolvedValue([]);
  });

  const renderApp = (route = '/') => render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>);

  it('does not call /me for visitors', async () => {
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it('refreshes a stored login from the server', async () => {
    localStorage.setItem('currentUser', JSON.stringify({ ...alice, community_tag: '@old' }));
    fetchMe.mockResolvedValueOnce(alice);

    renderApp();

    expect(await screen.findByText('@alice')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('currentUser')).community_tag).toBe('@alice');
  });

  it('forgets a stored login when the session has expired', async () => {
    localStorage.setItem('currentUser', JSON.stringify(alice));
    fetchMe.mockRejectedValueOnce(Object.assign(new Error('Authentication required'), { status: 401 }));

    renderApp();

    expect(await screen.findByRole('button', { name: 'Login' })).toBeInTheDocument();
    expect(localStorage.getItem('currentUser')).toBeNull();
  });

  it('keeps the stored login when the server is unreachable', async () => {
    localStorage.setItem('currentUser', JSON.stringify(alice));
    fetchMe.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    renderApp();

    await waitFor(() => expect(fetchMe).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument();
  });

  it('drops corrupted stored data', () => {
    localStorage.setItem('currentUser', '{not json');

    renderApp();

    expect(localStorage.getItem('currentUser')).toBeNull();
  });

  it('logs out even if the server call fails', async () => {
    localStorage.setItem('currentUser', JSON.stringify(alice));
    fetchMe.mockResolvedValueOnce(alice);
    logout.mockRejectedValueOnce(new Error('offline'));
    renderApp();

    fireEvent.click(await screen.findByRole('button', { name: 'Logout' }));

    expect(await screen.findByRole('button', { name: 'Login' })).toBeInTheDocument();
    expect(localStorage.getItem('currentUser')).toBeNull();
  });

  it('redirects unknown routes to home', async () => {
    renderApp('/no-such-page');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });
});
