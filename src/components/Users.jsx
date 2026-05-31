import {
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import User from './User';

function Users({ users, postsByUser, visibleCount, currentUser, followingIds, onToggleFollow, onLoadMore }) {
  const visibleUsers = users.slice(0, visibleCount);
  const hasMoreUsers = visibleCount < users.length;

  return (
    <>
      <TableContainer
        component={Paper}
        sx={{
          borderRadius: 3,
          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
          overflow: 'hidden',
        }}
      >
        <Table>
          <TableHead sx={{ bgcolor: 'primary.main' }}>
            <TableRow>
              <TableCell sx={{ color: 'primary.contrastText', fontWeight: 700 }}>Email</TableCell>
              <TableCell sx={{ color: 'primary.contrastText', fontWeight: 700 }}>Posts</TableCell>
              <TableCell align="right" sx={{ color: 'primary.contrastText', fontWeight: 700 }}>
                Action
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleUsers.map((user) => (
              <User
                key={user.id}
                user={user}
                postsCount={postsByUser[user.id] || 0}
                currentUser={currentUser}
                isFollowing={followingIds.has(user.id)}
                onToggleFollow={onToggleFollow}
              />
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {hasMoreUsers && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
          <Button variant="contained" size="large" onClick={onLoadMore} sx={{ textTransform: 'none' }}>
            Load More
          </Button>
        </Box>
      )}
    </>
  );
}

export default Users;
