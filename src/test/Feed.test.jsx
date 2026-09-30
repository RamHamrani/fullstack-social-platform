import { act, screen, waitFor } from '@testing-library/react';
import Feed from '../components/Feed';
import { fetchPosts } from '../api/api';
import { alice, makePost, observers, renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchPosts: vi.fn(),
}));

const page = (startId, count) =>
  Array.from({ length: count }, (_, index) => makePost({ id: startId - index, title: `Post ${startId - index}` }));

describe('Feed', () => {
  beforeEach(() => {
    fetchPosts.mockReset();
    observers().length = 0;
  });

  it('loads the first page, then the next page when the sentinel scrolls into view', async () => {
    fetchPosts.mockResolvedValueOnce(page(20, 10)).mockResolvedValueOnce(page(10, 3));

    renderWithRouter(<Feed mode="global" />);

    expect(await screen.findByText('Post 20')).toBeInTheDocument();
    expect(fetchPosts).toHaveBeenCalledWith({ userId: undefined, mode: 'global', beforeId: undefined, limit: 10 });

    act(() => observers().at(-1).trigger());

    expect(await screen.findByText('Post 8')).toBeInTheDocument();
    expect(fetchPosts).toHaveBeenLastCalledWith(expect.objectContaining({ beforeId: 11 }));
    expect(screen.queryByText('Scroll to load more...')).not.toBeInTheDocument();
  });

  it('ignores duplicate posts that shift between pages', async () => {
    fetchPosts.mockResolvedValueOnce(page(20, 10)).mockResolvedValueOnce([makePost({ id: 11, title: 'Post 11' }), makePost({ id: 5, title: 'Post 5' })]);

    renderWithRouter(<Feed />);
    await screen.findByText('Post 20');
    act(() => observers().at(-1).trigger());

    expect(await screen.findByText('Post 5')).toBeInTheDocument();
    expect(screen.getAllByText('Post 11')).toHaveLength(1);
  });

  it('does nothing when the sentinel is not intersecting', async () => {
    fetchPosts.mockResolvedValueOnce(page(20, 10));

    renderWithRouter(<Feed />);
    await screen.findByText('Post 20');
    act(() => observers().at(-1).trigger(false));

    expect(fetchPosts).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state', async () => {
    fetchPosts.mockResolvedValueOnce([]);

    renderWithRouter(<Feed />);

    expect(await screen.findByText('No posts found.')).toBeInTheDocument();
  });

  it('shows an error when loading fails', async () => {
    fetchPosts.mockRejectedValueOnce(new Error('down'));

    renderWithRouter(<Feed />);

    expect(await screen.findByText('Could not load posts. Please try again later.')).toBeInTheDocument();
  });

  it('asks logged-out visitors to log in for the following feed without calling the API', () => {
    renderWithRouter(<Feed mode="following" />);

    expect(screen.getByText('Log in to see posts from people you follow.')).toBeInTheDocument();
    expect(fetchPosts).not.toHaveBeenCalled();
  });

  it('shows the login prompt when the session has expired', async () => {
    fetchPosts.mockRejectedValueOnce(Object.assign(new Error('Authentication required'), { status: 401 }));

    renderWithRouter(<Feed mode="following" currentUser={alice} />);

    expect(await screen.findByText('Log in to see posts from people you follow.')).toBeInTheDocument();
  });

  it('reloads from scratch when the filters change', async () => {
    fetchPosts.mockResolvedValueOnce(page(5, 1)).mockResolvedValueOnce([makePost({ id: 99, title: 'Followed post' })]);

    const { rerender } = renderWithRouter(<Feed mode="global" currentUser={alice} />);
    await screen.findByText('Post 5');
    rerender(<Feed mode="following" currentUser={alice} />);

    await waitFor(() => expect(fetchPosts).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'following' })));
  });
});
