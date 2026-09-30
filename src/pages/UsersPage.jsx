import { useEffect, useState } from 'react';
import { Alert, Box, CircularProgress, Typography } from '@mui/material';
import Search from '../components/Search';
import Users from '../components/Users';
import { fetchUsers, fetchFollowing, followUser, unfollowUser, searchUsers } from '../api/api';

const USERS_PER_PAGE = 10;
const SEARCH_DELAY_MS = 300;

function UsersPage({ currentUser, onUserUpdate }) {
  const [users, setUsers] = useState([]);
  const [lastSearch, setLastSearch] = useState(null);
  const [postsByUser, setPostsByUser] = useState({});
  const [followingIds, setFollowingIds] = useState(new Set());
  const [searchValue, setSearchValue] = useState('');
  const [visibleCount, setVisibleCount] = useState(USERS_PER_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const viewerId = currentUser?.id;

  useEffect(() => {
    let mounted = true;

    fetchUsers().then((fetchedUsers) => {
      if (!mounted) return;
      if (fetchedUsers.length === 0) {
        setError('Could not load users. Please try again later.');
      }
      setUsers(fetchedUsers);
      setPostsByUser(Object.fromEntries(fetchedUsers.map((user) => [user.id, user.postsCount])));
      setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, []);

  // Follow buttons only render for a logged-in viewer, so there is nothing to load without one
  useEffect(() => {
    if (!viewerId) return undefined;
    let mounted = true;

    fetchFollowing(viewerId).then((following) => {
      if (mounted) setFollowingIds(new Set(following.map((user) => user.id)));
    });

    return () => {
      mounted = false;
    };
  }, [viewerId]);

  const query = searchValue.trim();

  // Ask the server once the user pauses typing
  useEffect(() => {
    if (!query) return undefined;

    let cancelled = false;
    const timer = setTimeout(() => {
      searchUsers(query)
        .then((results) => {
          if (!cancelled) setLastSearch({ query, results });
        })
        .catch(() => {
          if (!cancelled) setError('Search failed. Please try again.');
        });
    }, SEARCH_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleToggleFollow = async (userId, isFollowing) => {
    if (!currentUser) {
      setError('You must be logged in to follow users.');
      return;
    }

    try {
      const response = isFollowing ? await unfollowUser(userId) : await followUser(userId);
      setFollowingIds((prev) => {
        const update = new Set(prev);
        if (isFollowing) {
          update.delete(userId);
        } else {
          update.add(userId);
        }
        return update;
      });
      onUserUpdate?.({ ...currentUser, stats: response.current_user_stats });
    } catch (err) {
      setError(err.message || 'Unable to update follow status.');
    }
  };

  const handleSearchChange = (value) => {
    setSearchValue(value);
    setVisibleCount(USERS_PER_PAGE);
  };

  // While a new search is in flight, keep showing the previous results
  const searchResults = query ? lastSearch?.results ?? null : null;
  const shownUsers = searchResults ?? users;

  return (
    <>
      <Typography
        variant="h3"
        component="h1"
        sx={{ mb: 4, fontWeight: 700, color: 'text.primary' }}
      >
        Users
      </Typography>

      <Search value={searchValue} onChange={handleSearchChange} />

      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}

      {!loading && error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {!loading && searchResults?.length === 0 && (
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          No users match “{lastSearch.query}”.
        </Typography>
      )}

      {!loading && shownUsers.length > 0 && (
        <Users
          users={shownUsers}
          postsByUser={postsByUser}
          visibleCount={visibleCount}
          currentUser={currentUser}
          followingIds={followingIds}
          onToggleFollow={handleToggleFollow}
          onLoadMore={() => setVisibleCount((currentCount) => currentCount + USERS_PER_PAGE)}
        />
      )}
    </>
  );
}

export default UsersPage;
