import { Avatar, Button, TableCell, TableRow, Typography, Box } from '@mui/material';
import { useNavigate } from 'react-router-dom';

function User({ user, postsCount, currentUser, isFollowing, onToggleFollow }) {
  const navigate = useNavigate();
  const isSelf = currentUser?.id === user.id;

  const handleUserClick = () => {
    navigate(`/user-profile/${encodeURIComponent(user.id)}`);
  };

  return (
    <TableRow hover>
      <TableCell onClick={handleUserClick} sx={{ cursor: 'pointer' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Avatar
            src={
              user?.avatar_seed
                ? `https://api.dicebear.com/8.x/${encodeURIComponent(user.avatar_style || 'initials')}/svg?seed=${encodeURIComponent(user.avatar_seed)}`
                : ''
            }
            alt={user.name || user.email}
            sx={{ cursor: 'pointer' }}
          />
          <Box>
            <Typography variant="body1" sx={{ fontWeight: 700, cursor: 'pointer' }}>
              {user.email}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {user.name}
            </Typography>
          </Box>
        </Box>
      </TableCell>
      <TableCell align="center">{postsCount}</TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        {currentUser && !isSelf && (
          <Button
            variant={isFollowing ? 'outlined' : 'contained'}
            color={isFollowing ? 'secondary' : 'primary'}
            onClick={() => onToggleFollow(user.id, isFollowing)}
            sx={{ textTransform: 'none' }}
          >
            {isFollowing ? 'Unfollow' : 'Follow'}
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

export default User;