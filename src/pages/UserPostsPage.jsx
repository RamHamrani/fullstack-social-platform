import { Button, Stack, Typography, Alert, Box } from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import Feed from '../components/Feed';
import { useProfileUser } from '../hooks/useProfileUser';

function UserPostsPage({ currentUser, onUserUpdate }) {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { profileUser, isFollowing, loading, actionLoading, error, canFollow, toggleFollow } =
    useProfileUser(userId, currentUser, onUserUpdate);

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
            {profileUser ? `${profileUser.name}'s Posts` : 'User Posts'}
          </Typography>
          {profileUser?.community_tag && (
            <Typography variant="subtitle1" color="text.secondary">
              {profileUser.community_tag}
            </Typography>
          )}
        </Box>

        <Stack direction="row" spacing={2} alignItems="center">
          {canFollow && (
            <Button
              variant={isFollowing ? 'outlined' : 'contained'}
              color={isFollowing ? 'secondary' : 'primary'}
              disabled={actionLoading}
              onClick={toggleFollow}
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

      {!loading ? <Feed userId={userId} currentUser={currentUser} /> : <Typography color="text.secondary">Loading profile…</Typography>}
    </>
  );
}

export default UserPostsPage;
