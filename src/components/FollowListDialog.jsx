import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  List,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { fetchFollowers, fetchFollowing, getAvatarUrl } from '../api/api';

const LISTS = {
  followers: { load: fetchFollowers, title: 'Followers', empty: 'No followers yet.' },
  following: { load: fetchFollowing, title: 'Following', empty: 'Not following anyone yet.' },
};

function FollowList({ userId, config, onSelect }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    config
      .load(userId)
      .then((result) => {
        if (mounted) setUsers(result);
      })
      .catch(() => {
        if (mounted) setError('Could not load this list.');
      });

    return () => {
      mounted = false;
    };
  }, [config, userId]);

  if (error) {
    return <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>;
  }
  if (users === null) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }
  if (users.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>
        {config.empty}
      </Typography>
    );
  }
  return (
    <List disablePadding>
      {users.map((user) => (
        <ListItemButton key={user.id} onClick={() => onSelect(user.id)}>
          <ListItemAvatar>
            <Avatar src={getAvatarUrl(user)} alt={user.name} />
          </ListItemAvatar>
          <ListItemText primary={user.name} secondary={user.community_tag} />
        </ListItemButton>
      ))}
    </List>
  );
}

/** Lists who follows a user (kind="followers") or whom they follow (kind="following"). */
function FollowListDialog({ userId, kind, onClose }) {
  const navigate = useNavigate();
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const config = kind ? LISTS[kind] : null;

  const openProfile = (id) => {
    onClose();
    navigate(`/user-profile/${encodeURIComponent(id)}`);
  };

  return (
    <Dialog open={Boolean(config)} onClose={onClose} fullWidth maxWidth="xs" fullScreen={isPhone}>
      <DialogTitle>{config?.title}</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        {config && <FollowList key={`${kind}-${userId}`} userId={userId} config={config} onSelect={openProfile} />}
      </DialogContent>
    </Dialog>
  );
}

export default FollowListDialog;
