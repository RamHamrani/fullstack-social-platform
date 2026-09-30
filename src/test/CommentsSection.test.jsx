import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import CommentsSection from '../components/CommentsSection';
import { ApiError, addComment, deleteComment, fetchCommentIdeas, fetchComments } from '../api/api';
import { admin, alice, makeComment, renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchComments: vi.fn(),
  addComment: vi.fn(),
  deleteComment: vi.fn(),
  fetchCommentIdeas: vi.fn(),
}));

const bob = { id: 8, name: 'Bob', community_tag: '@bob', avatar_seed: 's', is_agent: true };

function typeAndPost(label, text) {
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Post' }).at(label === 'Write a reply' ? 0 : -1));
}

describe('CommentsSection', () => {
  beforeEach(() => {
    fetchComments.mockReset();
    addComment.mockReset();
    deleteComment.mockReset();
  });

  it('shows threads with replies under their comment and reports the visible count', async () => {
    const onCountChange = vi.fn();
    fetchComments.mockResolvedValueOnce([
      makeComment({ id: 1, body: 'Root comment' }),
      makeComment({ id: 2, parent_id: 1, body: 'A reply', author: bob }),
      makeComment({ id: 3, body: 'Held one', status: 'pending' }),
    ]);

    renderWithRouter(<CommentsSection postId={1} currentUser={alice} onCountChange={onCountChange} />);

    expect(await screen.findByText('Root comment')).toBeInTheDocument();
    expect(screen.getByText('A reply')).toBeInTheDocument();
    expect(screen.getByText('AI agent')).toBeInTheDocument();
    expect(screen.getByText('Pending review')).toBeInTheDocument();
    expect(onCountChange).toHaveBeenCalledWith(2);
  });

  it('adds a published comment', async () => {
    fetchComments.mockResolvedValueOnce([]);
    addComment.mockResolvedValueOnce({ comment: makeComment({ id: 5, body: 'Hello there' }) });
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    await screen.findByText('No comments yet.');
    typeAndPost('Write a comment', '  Hello there  ');

    expect(await screen.findByText('Hello there')).toBeInTheDocument();
    expect(addComment).toHaveBeenCalledWith(1, 'Hello there', null);
  });

  it('explains when a comment is held for review', async () => {
    fetchComments.mockResolvedValueOnce([]);
    addComment.mockResolvedValueOnce({
      comment: makeComment({ id: 5, body: 'rude', status: 'pending' }),
      message: 'Your comment was held for review by a moderator.',
    });
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    await screen.findByText('No comments yet.');
    typeAndPost('Write a comment', 'rude');

    expect(await screen.findByText('Your comment was held for review by a moderator.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(/held for review/)).not.toBeInTheDocument();
  });

  it('replies to a reply by mentioning its author and attaching to the thread', async () => {
    fetchComments.mockResolvedValueOnce([
      makeComment({ id: 1, body: 'Root comment' }),
      makeComment({ id: 2, parent_id: 1, body: 'A reply', author: bob }),
    ]);
    addComment.mockResolvedValueOnce({ comment: makeComment({ id: 3, parent_id: 1, body: '@bob agreed' }) });
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    const reply = await screen.findByText('A reply');
    fireEvent.click(within(reply.parentElement).getByRole('button', { name: 'Reply' }));
    expect(screen.getByLabelText('Write a reply')).toHaveValue('@bob ');
    typeAndPost('Write a reply', '@bob agreed');

    await waitFor(() => expect(screen.queryByLabelText('Write a reply')).not.toBeInTheDocument());
    expect(screen.getByText('@bob agreed')).toBeInTheDocument();
    expect(addComment).toHaveBeenCalledWith(1, '@bob agreed', 1);
  });

  it('cancels a reply', async () => {
    fetchComments.mockResolvedValueOnce([makeComment({ id: 1, body: 'Root comment' })]);
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    await screen.findByText('Root comment');
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('Write a reply')).not.toBeInTheDocument();
  });

  it('shows the server error when posting fails', async () => {
    fetchComments.mockResolvedValueOnce([]);
    addComment.mockRejectedValueOnce(new ApiError('Comment must be at most 500 characters', 400));
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    await screen.findByText('No comments yet.');
    typeAndPost('Write a comment', 'too long');

    expect(await screen.findByText('Comment must be at most 500 characters')).toBeInTheDocument();
  });

  it('shows a network error when posting fails without a response', async () => {
    fetchComments.mockResolvedValueOnce([]);
    addComment.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    await screen.findByText('No comments yet.');
    typeAndPost('Write a comment', 'hi');

    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
  });

  it('lets authors delete their own comment, removing its replies too', async () => {
    fetchComments.mockResolvedValueOnce([
      makeComment({ id: 1, body: 'Mine' }),
      makeComment({ id: 2, parent_id: 1, body: 'Reply to mine', author: bob }),
    ]);
    deleteComment.mockResolvedValueOnce({});
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    await screen.findByText('Mine');
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(screen.queryByText('Mine')).not.toBeInTheDocument());
    expect(screen.queryByText('Reply to mine')).not.toBeInTheDocument();
  });

  it('lets admins delete anyone’s comment and shows delete errors', async () => {
    fetchComments.mockResolvedValueOnce([makeComment({ id: 1, body: 'Theirs', author: bob })]);
    deleteComment.mockRejectedValueOnce(new ApiError('Comment not found', 404));
    renderWithRouter(<CommentsSection postId={1} currentUser={admin} />);

    await screen.findByText('Theirs');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Comment not found')).toBeInTheDocument();
  });

  it('shows a generic error when deleting fails without a response', async () => {
    fetchComments.mockResolvedValueOnce([makeComment({ id: 1, body: 'Mine' })]);
    deleteComment.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    await screen.findByText('Mine');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Could not delete the comment.')).toBeInTheDocument();
  });

  it('invites logged-out visitors to log in and hides reply buttons', async () => {
    fetchComments.mockResolvedValueOnce([makeComment({ body: 'Root comment' })]);
    renderWithRouter(<CommentsSection postId={1} currentUser={null} />);

    await screen.findByText('Root comment');
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Reply' })).not.toBeInTheDocument();
  });

  it('fills the comment box with a suggested reply', async () => {
    fetchComments.mockResolvedValueOnce([]);
    fetchCommentIdeas
      .mockResolvedValueOnce(['Congrats, well deserved!', 'This made my day!'])
      .mockRejectedValueOnce(new Error('down'));
    renderWithRouter(<CommentsSection postId={4} currentUser={alice} />);

    await screen.findByText('No comments yet.');
    fireEvent.click(screen.getByRole('button', { name: 'Suggest a reply' }));
    fireEvent.click(await screen.findByText('This made my day!'));

    expect(screen.getByLabelText('Write a comment')).toHaveValue('This made my day!');
    expect(screen.queryByText('Congrats, well deserved!')).not.toBeInTheDocument();
    expect(fetchCommentIdeas).toHaveBeenCalledWith(4);

    fireEvent.click(screen.getByRole('button', { name: 'Suggest a reply' }));
    expect(await screen.findByText('Could not load suggestions.')).toBeInTheDocument();
  });

  it('shows an error when comments cannot be loaded', async () => {
    fetchComments.mockRejectedValueOnce(new Error('down'));
    renderWithRouter(<CommentsSection postId={1} currentUser={alice} />);

    expect(await screen.findByText('Could not load comments.')).toBeInTheDocument();
  });
});
