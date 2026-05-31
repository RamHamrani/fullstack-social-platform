import { Button, Stack, Typography, Alert, Box } from '@mui/material';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Feed from '../components/Feed';
import { fetchUser, fetchFollowing, followUser, unfollowUser } from '../api/api';

function UserPostsPage({ currentUser, onUserUpdate }) {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [profileUser, setProfileUser] = useState(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;

    async function loadProfile() {
      setLoading(true);
      setError('');

      const fetchedUser = await fetchUser(userId);
      if (!mounted) return;

      if (!fetchedUser) {
        setError('Unable to load user profile.');
        setProfileUser(null);
        setLoading(false);
        return;
      }

      setProfileUser(fetchedUser);

      if (currentUser?.id && currentUser.id !== Number(userId)) {
        const following = await fetchFollowing(currentUser.id);
        if (!mounted) return;
        setIsFollowing(following.some((user) => user.id === Number(userId)));
      } else {
        setIsFollowing(false);
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      mounted = false;
    };
  }, [currentUser, userId]);

  const handleToggleFollow = async () => {
    if (!currentUser?.sessionId) {
      setError('Please log in to follow users.');
      return;
    }

    setActionLoading(true);
    setError('');

    try {
      if (isFollowing) {
        const response = await unfollowUser(currentUser.sessionId, Number(userId));
        setIsFollowing(false);
        if (response?.target_user_stats) {
          setProfileUser((prev) => (prev ? { ...prev, stats: response.target_user_stats } : prev));
        }
        if (onUserUpdate && response?.current_user_stats) {
          onUserUpdate({ ...currentUser, stats: response.current_user_stats });
          localStorage.setItem('currentUser', JSON.stringify({ ...currentUser, stats: response.current_user_stats }));
        }
      } else {
        const response = await followUser(currentUser.sessionId, Number(userId));
        setIsFollowing(true);
        if (response?.target_user_stats) {
          setProfileUser((prev) => (prev ? { ...prev, stats: response.target_user_stats } : prev));
        }
        if (onUserUpdate && response?.current_user_stats) {
          onUserUpdate({ ...currentUser, stats: response.current_user_stats });
          localStorage.setItem('currentUser', JSON.stringify({ ...currentUser, stats: response.current_user_stats }));
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to update follow status.');
    } finally {
      setActionLoading(false);
    }
  };

  const canFollow = currentUser && currentUser.id !== Number(userId);

  return (
    <>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 4 }}
      >
        <Box>
          <Typography variant="h3" component="h1" sx={{ fontWeight: 700, color: 'text.primary' }}>
            {profileUser ? `${profileUser.email}'s Posts` : 'User Posts'}
          </Typography>
          {profileUser?.name && (
            <Typography variant="subtitle1" color="text.secondary">
              {profileUser.name}
            </Typography>
          )}
        </Box>

        <Stack direction="row" spacing={2} alignItems="center">
          {canFollow && (
            <Button
              variant={isFollowing ? 'outlined' : 'contained'}
              color={isFollowing ? 'secondary' : 'primary'}
              disabled={actionLoading}
              onClick={handleToggleFollow}
              sx={{ textTransform: 'none' }}
            >
              {isFollowing ? 'Unfollow' : 'Follow'}
            </Button>
          )}
          <Button variant="outlined" onClick={() => navigate('/users')} sx={{ textTransform: 'none' }}>
            Back to Users
          </Button>
        </Stack>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {!loading ? <Feed userId={userId} /> : <Typography color="text.secondary">Loading profile…</Typography>}
    </>
  );
}

export default UserPostsPage;
