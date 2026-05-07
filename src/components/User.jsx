import { Button, TableCell, TableRow, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';

function User({ user, postsCount }) {
  const navigate = useNavigate();

  return (
    <TableRow hover>
      <TableCell>
        <Typography variant="body1" sx={{ fontWeight: 700 }}>
          {user.email}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {user.name}
        </Typography>
      </TableCell>
      <TableCell>{postsCount}</TableCell>
      <TableCell align="right">
        <Button
          variant="contained"
          onClick={() => navigate(`/user-posts/${encodeURIComponent(user.id)}`)}
          sx={{ textTransform: 'none' }}
        >
          See Posts
        </Button>
      </TableCell>
    </TableRow>
  );
}

export default User;
