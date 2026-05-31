import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, CardContent, Typography } from '@mui/material';
import UserProfileCard from '../components/UserProfileCard';
import { updateUserProfile, uploadAvatar, BACKEND_BASE_URL, getAvatarUrl } from '../api/api';

function About({ currentUser, onUserUpdate }) {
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

  const sessionId = useMemo(() => currentUser?.sessionId, [currentUser]);

  useEffect(() => {
    const nextProfile = {
      name: currentUser?.name || currentUser?.email || '',
      communityTag:
        currentUser?.community_tag ||
        (currentUser?.email ? `@${currentUser.email.split('@')[0]}` : ''),
      bio: currentUser?.bio || '',
      profileImage: getAvatarUrl(currentUser),
      stats: {
        posts: currentUser?.stats?.posts ?? '-',
        followers: currentUser?.stats?.followers ?? '-',
        following: currentUser?.stats?.following ?? '-',
      },
      achievements: Array.isArray(currentUser?.achievements) ? currentUser.achievements : [],
    };

    setProfileData(nextProfile);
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
    if (!currentUser || !sessionId) return;

    setSaveState({ saving: true, error: '', success: '' });

    try {
      const updated = await uploadAvatar(sessionId, file);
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
    if (!currentUser || !sessionId) return;

    setSaveState({ saving: true, error: '', success: '' });

    try {
      const updated = await updateUserProfile(sessionId, {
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
        <Card
          sx={{
            mb: 4,
            borderRadius: 3,
            boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
            overflow: 'hidden',
          }}
        >
          <CardContent sx={{ p: 4 }}>
            <Typography variant="h4" component="h1" sx={{ mb: 2, fontWeight: 700 }}>
              About
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 1.5, lineHeight: 1.8 }}>
              This app is a social feed for athletes and creators, built with React, Vite, and Flask.
              Edit your profile details below, and save to persist them to your account.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              If you are not signed in, you can still view the layout but only signed-in users can save profile updates.
            </Typography>
          </CardContent>
        </Card>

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

export default About;
