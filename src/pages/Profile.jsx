import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';
import UserProfileCard from '../components/UserProfileCard';
import FollowListDialog from '../components/FollowListDialog';
import { updateUserProfile, uploadAvatar, fetchUser, getAvatarUrl } from '../api/api';

const EMPTY_STATS = { posts: '-', followers: '-', following: '-' };

function formFromUser(user) {
  return {
    name: user.name || '',
    communityTag: user.community_tag || '',
    bio: user.bio || '',
  };
}

function ProfileEditor({ currentUser, onUserUpdate }) {
  const [form, setForm] = useState(() => formFromUser(currentUser));
  const [stats, setStats] = useState(currentUser.stats || EMPTY_STATS);
  const [isEditing, setIsEditing] = useState(false);
  const [saveState, setSaveState] = useState({ saving: false, error: '', success: '' });
  const [followDialog, setFollowDialog] = useState(null);

  // Counts change as other people follow this user, so always show fresh ones
  useEffect(() => {
    let mounted = true;
    fetchUser(currentUser.id).then((freshUser) => {
      if (mounted && freshUser) setStats(freshUser.stats);
    });
    return () => {
      mounted = false;
    };
  }, [currentUser.id]);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleAvatarChange = async (file) => {
    setSaveState({ saving: true, error: '', success: '' });

    try {
      const updated = await uploadAvatar(file);
      onUserUpdate({ ...currentUser, profile_picture: updated.profile_picture });
      setSaveState({ saving: false, error: '', success: 'Photo updated.' });
    } catch (error) {
      setSaveState({ saving: false, error: error?.message || 'Unable to upload photo.', success: '' });
    }
  };

  const handleSave = async () => {
    setSaveState({ saving: true, error: '', success: '' });

    try {
      const updated = await updateUserProfile({
        name: form.name.trim(),
        bio: form.bio.trim(),
        community_tag: form.communityTag.trim(),
      });

      const mergedUser = {
        ...currentUser,
        name: updated.name,
        bio: updated.bio,
        community_tag: updated.community_tag,
      };
      onUserUpdate(mergedUser);
      setForm(formFromUser(mergedUser));
      setSaveState({ saving: false, error: '', success: 'Profile saved successfully.' });
      setIsEditing(false);
    } catch (error) {
      setSaveState({
        saving: false,
        error: error?.message || 'Unable to save profile.',
        success: '',
      });
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setSaveState({ saving: false, error: '', success: '' });
    setForm(formFromUser(currentUser));
  };

  return (
    <Box sx={{ display: 'grid', justifyItems: 'center', py: { xs: 2, md: 6 } }}>
      <Box sx={{ width: '100%', maxWidth: 1080, px: { xs: 1, md: 0 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            Profile
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {!isEditing && (
              <Button
                variant="contained"
                onClick={() => setIsEditing(true)}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Edit profile
              </Button>
            )}
            {isEditing && (
              <>
                <Button
                  variant="contained"
                  onClick={handleSave}
                  disabled={saveState.saving}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  {saveState.saving ? 'Saving…' : 'Save changes'}
                </Button>
                <Button
                  variant="outlined"
                  onClick={handleCancel}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  Cancel
                </Button>
              </>
            )}
          </Box>
        </Box>

        {saveState.error ? (
          <Typography color="error" sx={{ mb: 2 }}>
            {saveState.error}
          </Typography>
        ) : null}
        {saveState.success ? (
          <Typography color="success.main" sx={{ mb: 2 }}>
            {saveState.success}
          </Typography>
        ) : null}

        <UserProfileCard
          {...form}
          stats={stats}
          profileImage={getAvatarUrl(currentUser)}
          isEditing={isEditing}
          onFieldChange={handleFieldChange}
          onAvatarChange={handleAvatarChange}
          onShowFollowers={() => setFollowDialog('followers')}
          onShowFollowing={() => setFollowDialog('following')}
        />
        <FollowListDialog userId={currentUser.id} kind={followDialog} onClose={() => setFollowDialog(null)} />
      </Box>
    </Box>
  );
}

function Profile({ currentUser, onUserUpdate }) {
  if (!currentUser) {
    return (
      <Box sx={{ py: 8, textAlign: 'center' }}>
        <Typography variant="h6" color="text.secondary" sx={{ mb: 2 }}>
          Log in to see and edit your profile.
        </Typography>
        <Button component={RouterLink} to="/login" variant="contained" sx={{ textTransform: 'none' }}>
          Log in
        </Button>
      </Box>
    );
  }

  return <ProfileEditor key={currentUser.id} currentUser={currentUser} onUserUpdate={onUserUpdate} />;
}

export default Profile;
