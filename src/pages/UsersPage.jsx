import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, CircularProgress, Typography } from '@mui/material';
import Search from '../components/Search';
import Users from '../components/Users';
import { fetchUsers } from '../api/api';

const USERS_PER_PAGE = 10;

function UsersPage() {
  const [users, setUsers] = useState([]);
  const [postsByUser, setPostsByUser] = useState({});
  const [searchValue, setSearchValue] = useState('');
  const [visibleCount, setVisibleCount] = useState(USERS_PER_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadUsersPage() {
      setLoading(true);
      setError('');

      const fetchedUsers = await fetchUsers();

      if (fetchedUsers.length === 0) {
        setError('Could not load users. Please try again later.');
      }

      const nextPostsByUser = fetchedUsers.reduce((counts, user) => {
        counts[user.id] = user.postsCount;
        return counts;
      }, {});

      setUsers(fetchedUsers);
      setPostsByUser(nextPostsByUser);
      setLoading(false);
    }

    loadUsersPage();
  }, []);

  const filteredUsers = useMemo(() => {
    const searchText = searchValue.trim().toLowerCase();

    if (!searchText) {
      return users;
    }

    return users.filter((user) => user.email.toLowerCase().includes(searchText));
  }, [searchValue, users]);

  const handleSearchChange = (value) => {
    setSearchValue(value);
    setVisibleCount(USERS_PER_PAGE);
  };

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

      {!loading && (
        <Users
          users={filteredUsers}
          postsByUser={postsByUser}
          visibleCount={visibleCount}
          onLoadMore={() => setVisibleCount((currentCount) => currentCount + USERS_PER_PAGE)}
        />
      )}
    </>
  );
}

export default UsersPage;
