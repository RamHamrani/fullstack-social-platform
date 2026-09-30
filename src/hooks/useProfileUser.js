import { useEffect, useState } from 'react';
import { fetchFollowing, fetchUser, followUser, unfollowUser } from '../api/api';

/**
 * Loads another user's profile plus whether the current user follows them,
 * and exposes a follow/unfollow toggle that keeps both users' stats fresh.
 */
export function useProfileUser(userId, currentUser, onUserUpdate) {
  const [profileUser, setProfileUser] = useState(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  const viewerId = currentUser?.id;
  const targetId = Number(userId);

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

      if (viewerId && viewerId !== targetId) {
        const following = await fetchFollowing(viewerId);
        if (!mounted) return;
        setIsFollowing(following.some((user) => user.id === targetId));
      } else {
        setIsFollowing(false);
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      mounted = false;
    };
  }, [userId, targetId, viewerId]);

  const toggleFollow = async () => {
    if (!currentUser) {
      setError('Please log in to follow users.');
      return;
    }

    setActionLoading(true);
    setError('');

    try {
      const response = isFollowing ? await unfollowUser(targetId) : await followUser(targetId);
      setIsFollowing(!isFollowing);
      setProfileUser((prev) => (prev ? { ...prev, stats: response.target_user_stats } : prev));
      onUserUpdate?.({ ...currentUser, stats: response.current_user_stats });
    } catch (err) {
      setError(err.message || 'Unable to update follow status.');
    } finally {
      setActionLoading(false);
    }
  };

  const canFollow = Boolean(currentUser) && viewerId !== targetId;

  return { profileUser, isFollowing, loading, actionLoading, error, canFollow, toggleFollow };
}
