import { fireEvent, screen } from '@testing-library/react';
import FollowListDialog from '../components/FollowListDialog';
import { fetchFollowers, fetchFollowing } from '../api/api';
import { renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchFollowers: vi.fn(),
  fetchFollowing: vi.fn(),
}));

describe('FollowListDialog', () => {
  it('lists followers and opens a profile', async () => {
    const onClose = vi.fn();
    fetchFollowers.mockResolvedValueOnce([{ id: 3, name: 'Cara', community_tag: '@cara' }]);
    renderWithRouter(<FollowListDialog userId={1} kind="followers" onClose={onClose} />, { path: '/' });

    expect(screen.getByText('Followers')).toBeInTheDocument();
    fireEvent.click(await screen.findByText('Cara'));

    expect(onClose).toHaveBeenCalled();
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
  });

  it('shows an empty following list', async () => {
    fetchFollowing.mockResolvedValueOnce([]);
    renderWithRouter(<FollowListDialog userId={1} kind="following" onClose={() => {}} />);

    expect(await screen.findByText('Not following anyone yet.')).toBeInTheDocument();
  });

  it('shows an error when the list fails to load', async () => {
    fetchFollowers.mockRejectedValueOnce(new Error('down'));
    renderWithRouter(<FollowListDialog userId={1} kind="followers" onClose={() => {}} />);

    expect(await screen.findByText('Could not load this list.')).toBeInTheDocument();
  });

  it('renders nothing while closed', () => {
    renderWithRouter(<FollowListDialog userId={1} kind={null} onClose={() => {}} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
