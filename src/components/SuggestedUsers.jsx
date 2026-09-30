import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Link,
  Stack,
  Typography,
} from '@mui/material';
import { fetchSuggestedUsers, followUser, getAvatarUrl } from '../api/api';

function reasonFor(user) {
  if (user.followed_by?.length) {
    const [first, ...others] = user.followed_by;
    return others.length ? `Followed by ${first} and ${others.length} more` : `Followed by ${first}`;
  }
  if (user.follower_count) {
    return `${user.follower_count} follower${user.follower_count === 1 ? '' : 's'}`;
  }
  return 'New here';
}

/** "Who to follow": accounts followed by people you follow, then popular accounts. */
function SuggestedUsers({ currentUser, onUserUpdate, limit = 5 }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    fetchSuggestedUsers(limit)
      .then((result) => {
        if (mounted) setUsers(result);
      })
      .catch(() => {
        if (mounted) setError('Could not load suggestions.');
      });
    return () => {
      mounted = false;
    };
  }, [limit, currentUser?.id]);

  const handleFollow = async (user) => {
    try {
      const response = await followUser(user.id);
      setUsers((prev) => prev.filter((item) => item.id !== user.id));
      onUserUpdate?.({ ...currentUser, stats: response.current_user_stats });
    } catch {
      setError('Could not follow this user.');
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 2 }}>
          Who to follow
        </Typography>
        {error && <Typography variant="body2" color="error" sx={{ mb: 1 }}>{error}</Typography>}
        {users === null && !error && <CircularProgress size={24} aria-label="Loading suggestions" />}
        {users?.length === 0 && (
          <Typography variant="body2" color="text.secondary">You follow everyone we would suggest.</Typography>
        )}
        <Stack spacing={1.5}>
          {(users || []).map((user) => (
            <Box key={user.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Avatar src={getAvatarUrl(user)} alt="" sx={{ width: 36, height: 36 }} />
              <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                <Link
                  component={RouterLink}
                  to={`/user-profile/${user.id}`}
                  underline="hover"
                  color="text.primary"
                  sx={{ fontWeight: 700, display: 'block' }}
                  noWrap
                >
                  {user.name}
                </Link>
                <Typography variant="caption" color="text.secondary" noWrap component="p">
                  {user.community_tag} · {reasonFor(user)}
                </Typography>
              </Box>
              {currentUser && (
                <Button size="small" variant="outlined" onClick={() => handleFollow(user)} sx={{ textTransform: 'none' }}>
                  Follow
                </Button>
              )}
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

export default SuggestedUsers;
