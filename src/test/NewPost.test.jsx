import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import NewPost from '../pages/NewPost';
import { ApiError, createPost, fetchPostIdeas } from '../api/api';
import { alice } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  createPost: vi.fn(),
  fetchPostIdeas: vi.fn(),
}));

const editorText = () => screen.getByRole('textbox', { name: 'Post content' }).textContent;

async function chooseIdea() {
  fetchPostIdeas.mockResolvedValueOnce([
    { title: 'Derby thoughts', body: '<p>What a <span class="pe-hashtag">#derby</span></p>', text: 'What a #derby' },
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Suggest a post' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use idea: Derby thoughts' }));
  await waitFor(() => expect(editorText()).toBe('What a #derby'));
}

describe('NewPost', () => {
  beforeEach(() => {
    createPost.mockReset();
    fetchPostIdeas.mockReset();
    global.URL.createObjectURL = vi.fn(() => 'blob:preview');
  });

  it('asks visitors to log in and disables publishing', () => {
    render(<NewPost currentUser={null} />);

    expect(screen.getByText('You must be logged in to publish a post.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suggest a post' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  it('fills the title and body from a suggested post, then publishes with an image', async () => {
    createPost.mockResolvedValueOnce({ id: 1 });
    render(<NewPost currentUser={alice} />);

    await chooseIdea();
    expect(screen.getByPlaceholderText('Enter post title...')).toHaveValue('Derby thoughts');
    const image = new File(['x'], 'a.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('image-input'), { target: { files: [image] } });
    expect(screen.getByAltText('Preview')).toHaveAttribute('src', 'blob:preview');

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    expect(await screen.findByText('Post published successfully.')).toBeInTheDocument();
    expect(createPost).toHaveBeenCalledWith(expect.objectContaining({ title: 'Derby thoughts', image }));
    expect(screen.getByPlaceholderText('Enter post title...')).toHaveValue('');
    await waitFor(() => expect(editorText()).toBe(''));
  });

  it('requires a title and keeps the text when publishing fails', async () => {
    createPost.mockRejectedValueOnce(new ApiError('Body must be at most 280 characters', 400));
    render(<NewPost currentUser={alice} />);
    await chooseIdea();

    fireEvent.change(screen.getByPlaceholderText('Enter post title...'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Please add a title.')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Enter post title...'), { target: { value: 'T' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Body must be at most 280 characters')).toBeInTheDocument();
    expect(editorText()).toBe('What a #derby');
  });

  it('reports network errors when publishing or loading ideas', async () => {
    createPost.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<NewPost currentUser={alice} />);
    await chooseIdea();

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fetchPostIdeas.mockRejectedValueOnce(new ApiError('Authentication required', 401));
    fireEvent.click(screen.getByRole('button', { name: 'Suggest a post' }));
    expect(await screen.findByText('Authentication required')).toBeInTheDocument();
  });
});
