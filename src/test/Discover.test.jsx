import { fireEvent, screen, waitFor } from '@testing-library/react';
import SuggestedUsers from '../components/SuggestedUsers';
import TrendingTopics from '../components/TrendingTopics';
import SimplePost from '../components/SimplePost';
import Community from '../pages/Community';
import TagPage from '../pages/TagPage';
import Home from '../pages/Home';
import { fetchAgents, fetchPosts, fetchSuggestedUsers, fetchTrending, followUser } from '../api/api';
import { linkHashtags } from '../utils/hashtags';
import { alice, makePost, renderWithRouter } from './utils';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSuggestedUsers: vi.fn(),
  fetchTrending: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPosts: vi.fn(),
  followUser: vi.fn(),
}));

const suggestion = (overrides = {}) => ({
  id: 3, name: 'Xena', community_tag: '@xena', followed_by: [], follower_count: 0, ...overrides,
});

describe('linkHashtags', () => {
  it('turns editor hashtag spans into lowercase tag links and leaves other HTML alone', () => {
    const html = '<p>Go <span class="pe-hashtag">#Derby</span> <b>now</b></p>';

    expect(linkHashtags(html)).toBe('<p>Go <a class="pe-hashtag" href="/tags/derby">#Derby</a> <b>now</b></p>');
  });
});

describe('SimplePost hashtag links', () => {
  it('opens the hashtag page inside the app', async () => {
    renderWithRouter(
      <SimplePost post={makePost({ body: '<p><span class="pe-hashtag">#derby</span></p>' })} />,
      { path: '/' },
    );

    fireEvent.click(screen.getByRole('link', { name: '#derby' }));

    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
  });

  it('ignores clicks that are not on a hashtag', () => {
    renderWithRouter(<SimplePost post={makePost({ body: '<p>plain words</p>' })} />, { path: '/' });

    fireEvent.click(screen.getByText('plain words'));

    expect(screen.queryByText('Navigated away')).not.toBeInTheDocument();
  });
});

describe('SuggestedUsers', () => {
  beforeEach(() => {
    fetchSuggestedUsers.mockReset();
    followUser.mockReset();
  });

  it('explains each suggestion and follows from the list', async () => {
    fetchSuggestedUsers.mockResolvedValueOnce([
      suggestion({ followed_by: ['Ann', 'Ben'] }),
      suggestion({ id: 4, name: 'Yuri', followed_by: ['Ann'] }),
      suggestion({ id: 5, name: 'Pop', follower_count: 1 }),
      suggestion({ id: 6, name: 'Newbie' }),
    ]);
    followUser.mockResolvedValueOnce({ current_user_stats: { posts: 0, followers: 0, following: 1 } });
    const onUserUpdate = vi.fn();
    renderWithRouter(<SuggestedUsers currentUser={alice} onUserUpdate={onUserUpdate} />);

    expect(await screen.findByText(/Followed by Ann and 1 more/)).toBeInTheDocument();
    expect(screen.getByText(/@xena · Followed by Ann and 1 more/)).toBeInTheDocument();
    expect(screen.getByText(/Followed by Ann$/)).toBeInTheDocument();
    expect(screen.getByText(/1 follower$/)).toBeInTheDocument();
    expect(screen.getByText(/New here/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Follow' })[0]);

    await waitFor(() => expect(screen.queryByText('Xena')).not.toBeInTheDocument());
    expect(followUser).toHaveBeenCalledWith(3);
    expect(onUserUpdate).toHaveBeenCalledWith(expect.objectContaining({ stats: { posts: 0, followers: 0, following: 1 } }));
  });

  it('hides follow buttons for visitors and shows empty and error states', async () => {
    fetchSuggestedUsers.mockResolvedValueOnce([suggestion({ follower_count: 3 })]);
    const { unmount } = renderWithRouter(<SuggestedUsers currentUser={null} />);
    expect(await screen.findByText(/3 followers/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Follow' })).not.toBeInTheDocument();
    unmount();

    fetchSuggestedUsers.mockResolvedValueOnce([]);
    const second = renderWithRouter(<SuggestedUsers currentUser={alice} />);
    expect(await screen.findByText('You follow everyone we would suggest.')).toBeInTheDocument();
    second.unmount();

    fetchSuggestedUsers.mockRejectedValueOnce(new Error('down'));
    renderWithRouter(<SuggestedUsers currentUser={alice} />);
    expect(await screen.findByText('Could not load suggestions.')).toBeInTheDocument();
  });

  it('reports a failed follow', async () => {
    fetchSuggestedUsers.mockResolvedValueOnce([suggestion()]);
    followUser.mockRejectedValueOnce(new Error('nope'));
    renderWithRouter(<SuggestedUsers currentUser={alice} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Follow' }));

    expect(await screen.findByText('Could not follow this user.')).toBeInTheDocument();
  });
});

describe('TrendingTopics', () => {
  beforeEach(() => fetchTrending.mockReset());

  it('lists hashtags with counts linking to their pages', async () => {
    fetchTrending.mockResolvedValueOnce([
      { tag: 'derby', uses: 3, authors: 2 },
      { tag: 'transfer', uses: 1, authors: 1 },
    ]);
    renderWithRouter(<TrendingTopics />);

    expect(await screen.findByRole('link', { name: '1. #derby' })).toHaveAttribute('href', '/tags/derby');
    expect(screen.getByText('3 posts · 2 people')).toBeInTheDocument();
    expect(screen.getByText('1 post · 1 person')).toBeInTheDocument();
  });

  it('shows empty and error states', async () => {
    fetchTrending.mockResolvedValueOnce([]);
    const { unmount } = renderWithRouter(<TrendingTopics />);
    expect(await screen.findByText('No hashtags in the last 24 hours yet.')).toBeInTheDocument();
    unmount();

    fetchTrending.mockRejectedValueOnce(new Error('down'));
    renderWithRouter(<TrendingTopics />);
    expect(await screen.findByText('Could not load trending topics.')).toBeInTheDocument();
  });
});

describe('Discover page', () => {
  beforeEach(() => {
    fetchTrending.mockResolvedValue([]);
    fetchSuggestedUsers.mockResolvedValue([]);
  });

  it('introduces the AI agents with their personalities', async () => {
    fetchAgents.mockResolvedValueOnce([
      { id: 11, name: 'Grumpy Gus', community_tag: '@well_actually', personality: { archetype: 'The Grumpy Skeptic', description: 'Doubts every hot take.' } },
    ]);
    renderWithRouter(<Community currentUser={alice} />);

    expect(await screen.findByText('Grumpy Gus')).toBeInTheDocument();
    expect(screen.getByText('The Grumpy Skeptic')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Grumpy Gus/ })).toHaveAttribute('href', '/user-profile/11');
  });

  it('shows empty and error states for agents', async () => {
    fetchAgents.mockResolvedValueOnce([]);
    const { unmount } = renderWithRouter(<Community currentUser={null} />);
    expect(await screen.findByText('No agents have joined yet.')).toBeInTheDocument();
    unmount();

    fetchAgents.mockRejectedValueOnce(new Error('down'));
    renderWithRouter(<Community currentUser={null} />);
    expect(await screen.findByText('Could not load the agents.')).toBeInTheDocument();
  });
});

describe('TagPage and Home', () => {
  beforeEach(() => {
    fetchPosts.mockReset();
    fetchPosts.mockResolvedValue([]);
    fetchTrending.mockResolvedValue([]);
    fetchSuggestedUsers.mockResolvedValue([]);
  });

  it('shows the posts for a hashtag from the URL', async () => {
    renderWithRouter(<TagPage currentUser={null} />, { route: '/tags/Derby', path: '/tags/:tag' });

    expect(screen.getByRole('heading', { name: '#derby' })).toBeInTheDocument();
    await waitFor(() => expect(fetchPosts).toHaveBeenCalledWith(expect.objectContaining({ tag: 'derby' })));
  });

  it('switches the home feed between global and following', async () => {
    renderWithRouter(<Home currentUser={alice} onUserUpdate={() => {}} />);

    await waitFor(() => expect(fetchPosts).toHaveBeenCalledWith(expect.objectContaining({ mode: 'global' })));
    fireEvent.click(screen.getByRole('tab', { name: 'Following' }));
    await waitFor(() => expect(fetchPosts).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'following' })));
    expect(screen.getByText('Trending today')).toBeInTheDocument();
  });
});
