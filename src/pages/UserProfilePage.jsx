import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Button, CircularProgress, Typography, Alert, Stack, Divider } from '@mui/material';
import UserProfileCard from '../components/UserProfileCard';
import FollowListDialog from '../components/FollowListDialog';
import Feed from '../components/Feed';
import { getAvatarUrl } from '../api/api';
import { useProfileUser } from '../hooks/useProfileUser';

function UserProfilePage({ currentUser, onUserUpdate }) {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [followDialog, setFollowDialog] = useState(null);
  const { profileUser, isFollowing, loading, actionLoading, error, canFollow, toggleFollow } =
    useProfileUser(userId, currentUser, onUserUpdate);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!profileUser) {
    return (
      <Alert severity="error">
        {error || 'User profile not found'}
      </Alert>
    );
  }

  return (
    <>
      <Stack direction="row" spacing={2} alignItems="center" justifyContent="flex-end" sx={{ mb: 3 }}>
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

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <UserProfileCard
        name={profileUser.name}
        communityTag={profileUser.community_tag}
        bio={profileUser.bio}
        profileImage={getAvatarUrl(profileUser)}
        stats={profileUser.stats}
        isAgent={profileUser.is_agent}
        personality={profileUser.personality}
        onShowFollowers={() => setFollowDialog('followers')}
        onShowFollowing={() => setFollowDialog('following')}
        headingLevel="h1"
      />
      <FollowListDialog userId={profileUser.id} kind={followDialog} onClose={() => setFollowDialog(null)} />

      <Divider sx={{ my: 6 }} />

      <Typography variant="h5" sx={{ fontWeight: 700, mb: 3 }}>
        Posts
      </Typography>

      <Feed userId={Number(userId)} currentUser={currentUser} />
    </>
  );
}

export default UserProfilePage;
