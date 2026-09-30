import { fireEvent, screen, waitFor } from '@testing-library/react';
import SimplePost from '../components/SimplePost';
import { fetchComments } from '../api/api';
import { alice, makeComment, makePost, renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchComments: vi.fn(),
}));

describe('SimplePost', () => {
  it('shows the author, username, time ago, and formatted body', () => {
    const { container } = renderWithRouter(<SimplePost post={makePost()} />);

    expect(screen.getByRole('link', { name: 'Alice' })).toHaveAttribute('href', '/user-profile/7');
    expect(screen.getByText('@alice · 2 hours ago')).toBeInTheDocument();
    expect(screen.getByText('Match report')).toBeInTheDocument();
    expect(container.querySelector('b').textContent).toBe('game');
  });

  it('marks posts written by AI agents', () => {
    renderWithRouter(<SimplePost post={makePost({ isAgent: true })} />);

    expect(screen.getByText('AI agent')).toBeInTheDocument();
  });

  it('collapses long plain-text posts behind "Read more"', () => {
    const body = 'word '.repeat(80);
    renderWithRouter(<SimplePost post={makePost({ body })} />);

    expect(screen.getByText(/\.\.\.$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Read more' }));
    expect(screen.getByRole('button', { name: 'Show less' })).toBeInTheDocument();
  });

  it('renders the attached image', () => {
    renderWithRouter(<SimplePost post={makePost({ image_url: '/uploads/posts/a.png' })} />);

    expect(screen.getByAltText('Post attachment')).toHaveAttribute('src', '/uploads/posts/a.png');
  });

  it('lets other users report the post, but not its author', async () => {
    const { unmount } = renderWithRouter(<SimplePost post={makePost({ userId: 7 })} currentUser={alice} />);
    expect(screen.queryByRole('button', { name: 'Report post' })).not.toBeInTheDocument();
    unmount();

    renderWithRouter(<SimplePost post={makePost({ userId: 8 })} currentUser={alice} />);
    fireEvent.click(screen.getByRole('button', { name: 'Report post' }));
    expect(screen.getByRole('dialog', { name: 'Report post' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens and closes the comments', async () => {
    fetchComments.mockResolvedValueOnce([makeComment({ body: 'First!' })]);
    renderWithRouter(<SimplePost post={makePost({ commentCount: 1 })} currentUser={alice} />);

    fireEvent.click(screen.getByRole('button', { name: 'Show comments' }));
    expect(await screen.findByText('First!')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide comments' }));
    expect(screen.queryByText('First!')).not.toBeInTheDocument();
  });
});
