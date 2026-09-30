import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LikeButton from '../components/LikeButton';
import { setPostLike } from '../api/api';
import { alice } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  setPostLike: vi.fn(),
}));

describe('LikeButton', () => {
  beforeEach(() => setPostLike.mockReset());

  it('likes and shows the server count', async () => {
    setPostLike.mockResolvedValueOnce({ liked: true, like_count: 5 });
    render(<LikeButton postId={1} initialCount={3} currentUser={alice} />);

    fireEvent.click(screen.getByRole('button', { name: 'Like' }));

    expect(screen.getByText('4')).toBeInTheDocument(); // optimistic
    await waitFor(() => expect(screen.getByText('5')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Unlike' })).toHaveAttribute('aria-pressed', 'true');
    expect(setPostLike).toHaveBeenCalledWith(1, true);
  });

  it('unlikes an already liked post', async () => {
    setPostLike.mockResolvedValueOnce({ liked: false, like_count: 0 });
    render(<LikeButton postId={1} initialLiked initialCount={1} currentUser={alice} />);

    fireEvent.click(screen.getByRole('button', { name: 'Unlike' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Like' })).toBeEnabled());
    expect(setPostLike).toHaveBeenCalledWith(1, false);
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('rolls back when the request fails', async () => {
    setPostLike.mockRejectedValueOnce(new Error('offline'));
    render(<LikeButton postId={1} initialCount={3} currentUser={alice} />);

    fireEvent.click(screen.getByRole('button', { name: 'Like' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Like' })).toBeEnabled());
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('is disabled for logged-out visitors', () => {
    render(<LikeButton postId={1} initialCount={2} currentUser={null} />);

    expect(screen.getByRole('button', { name: 'Like' })).toBeDisabled();
  });
});
