import { Button, Stack, Typography } from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import Feed from '../components/Feed';

function UserPostsPage() {
  const { userId } = useParams();
  const navigate = useNavigate();

  return (
    <>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 4 }}
      >
        <Typography variant="h3" component="h1" sx={{ fontWeight: 700, color: 'text.primary' }}>
          User Posts
        </Typography>
        <Button variant="outlined" onClick={() => navigate('/users')} sx={{ textTransform: 'none' }}>
          Back to Users
        </Button>
      </Stack>
      <Feed userId={userId} />
    </>
  );
}

export default UserPostsPage;
