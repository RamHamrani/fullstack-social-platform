import { useEffect, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import UserProfileCard from '../components/UserProfileCard';
import { updateUserProfile, uploadAvatar, fetchUser, BACKEND_BASE_URL, getAvatarUrl } from '../api/api';

function Profile({ currentUser, onUserUpdate }) {
  const [profileData, setProfileData] = useState({
    name: '',
    communityTag: '',
    bio: '',
    profileImage: '',
    stats: { posts: '-', followers: '-', following: '-' },
    achievements: [],
  });
  const [isEditing, setIsEditing] = useState(false);
  const [saveState, setSaveState] = useState({ saving: false, error: '', success: '' });

  useEffect(() => {
    if (!currentUser?.id) return;

    fetchUser(currentUser.id).then((freshUser) => {
      const stats = freshUser?.stats || currentUser?.stats || { posts: '-', followers: '-', following: '-' };
      setProfileData({
        name: currentUser?.name || currentUser?.email || '',
        communityTag:
          currentUser?.community_tag ||
          (currentUser?.email ? `@${currentUser.email.split('@')[0]}` : ''),
        bio: currentUser?.bio || '',
        profileImage: getAvatarUrl(currentUser),
        stats,
        achievements: Array.isArray(currentUser?.achievements) ? currentUser.achievements : [],
      });
    });

    setSaveState({ saving: false, error: '', success: '' });
    setIsEditing(false);
  }, [currentUser]);

  const handleFieldChange = (field, value) => {
    setProfileData((prev) => ({ ...prev, [field]: value }));
  };

  const handleAchievementChange = (index, field, value) => {
    setProfileData((prev) => ({
      ...prev,
      achievements: prev.achievements.map((achievement, idx) =>
        idx === index ? { ...achievement, [field]: value } : achievement
      ),
    }));
  };

  const handleAddAchievement = () => {
    setProfileData((prev) => ({
      ...prev,
      achievements: [
        ...prev.achievements,
        {
          id: `new-${Date.now()}`,
          title: '',
          subtitle: '',
          iconType: 'Gold Medalist',
        },
      ],
    }));
  };

  const handleRemoveAchievement = (index) => {
    setProfileData((prev) => ({
      ...prev,
      achievements: prev.achievements.filter((_, idx) => idx !== index),
    }));
  };

  const handleAvatarChange = async (file) => {
    if (!currentUser) return;

    setSaveState({ saving: true, error: '', success: '' });

    try {
      const updated = await uploadAvatar(file);
      const mergedUser = { ...currentUser, profile_picture: updated.profile_picture };
      onUserUpdate(mergedUser);
      localStorage.setItem('currentUser', JSON.stringify(mergedUser));
      setProfileData((prev) => ({
        ...prev,
        profileImage: updated.profile_picture
          ? `${BACKEND_BASE_URL}${updated.profile_picture}`
          : prev.profileImage,
      }));
      setSaveState({ saving: false, error: '', success: 'Photo updated.' });
    } catch (error) {
      setSaveState({ saving: false, error: error?.message || 'Unable to upload photo.', success: '' });
    }
  };

  const handleSave = async () => {
    if (!currentUser) return;

    setSaveState({ saving: true, error: '', success: '' });

    try {
      const updated = await updateUserProfile({
        name: profileData.name.trim(),
        bio: profileData.bio.trim(),
        community_tag: profileData.communityTag.trim(),
      });

      const mergedUser = {
        ...currentUser,
        name: updated.name,
        bio: updated.bio,
        community_tag: updated.community_tag,
      };

      onUserUpdate(mergedUser);
      localStorage.setItem('currentUser', JSON.stringify(mergedUser));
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
    if (!currentUser) return;
    setIsEditing(false);
    setSaveState({ saving: false, error: '', success: '' });
    setProfileData((prev) => ({
      ...prev,
      name: currentUser.name || currentUser.email || '',
      communityTag:
        currentUser.community_tag ||
        (currentUser.email ? `@${currentUser.email.split('@')[0]}` : ''),
      bio: currentUser.bio || '',
    }));
  };

  return (
    <Box sx={{ display: 'grid', justifyItems: 'center', py: { xs: 2, md: 6 } }}>
      <Box sx={{ width: '100%', maxWidth: 1080, px: { xs: 1, md: 0 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            Profile
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              variant={isEditing ? 'outlined' : 'contained'}
              onClick={() => setIsEditing((prev) => !prev)}
              disabled={!currentUser}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              {isEditing ? 'Editing profile' : 'Edit profile'}
            </Button>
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
          {...profileData}
          isEditing={isEditing}
          onFieldChange={handleFieldChange}
          onAchievementChange={handleAchievementChange}
          onAddAchievement={handleAddAchievement}
          onRemoveAchievement={handleRemoveAchievement}
          onAvatarChange={handleAvatarChange}
        />
      </Box>
    </Box>
  );
}

export default Profile;
