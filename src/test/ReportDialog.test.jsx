import { fireEvent, render, screen } from '@testing-library/react';
import ReportDialog from '../components/ReportDialog';
import { ApiError, reportPost } from '../api/api';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  reportPost: vi.fn(),
}));

describe('ReportDialog', () => {
  beforeEach(() => reportPost.mockReset());

  it('sends the chosen reason with optional details and confirms', async () => {
    reportPost.mockResolvedValueOnce({ message: 'Thanks, a moderator will review this post.' });
    const onClose = vi.fn();
    render(<ReportDialog postId={4} onClose={onClose} />);

    fireEvent.click(screen.getByLabelText('Misinformation'));
    fireEvent.change(screen.getByLabelText('Details (optional)'), { target: { value: 'Wrong score' } });
    fireEvent.click(screen.getByRole('button', { name: 'Report' }));

    expect(await screen.findByText('Thanks, a moderator will review this post.')).toBeInTheDocument();
    expect(reportPost).toHaveBeenCalledWith(4, 'Misinformation: Wrong score');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('requires details when "Other" is chosen', () => {
    render(<ReportDialog postId={4} onClose={() => {}} />);

    fireEvent.click(screen.getByLabelText('Other'));

    expect(screen.getByRole('button', { name: 'Report' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('What is wrong?'), { target: { value: 'Doxxing' } });
    expect(screen.getByRole('button', { name: 'Report' })).toBeEnabled();
  });

  it('shows server and network errors', async () => {
    reportPost
      .mockRejectedValueOnce(new ApiError('You already reported this post', 409))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<ReportDialog postId={4} onClose={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Report' }));
    expect(await screen.findByText('You already reported this post')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Report' }));
    expect(await screen.findByText('Unable to contact the server.')).toBeInTheDocument();
  });
});
