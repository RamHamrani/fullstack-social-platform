import { Typography } from '@mui/material';
import Feed from '../components/Feed';

function Home() {
  return (
    <>
      <Typography
        variant="h3"
        component="h1"
        sx={{ mb: 4, fontWeight: 700, color: 'text.primary' }}
      >
        Home page
      </Typography>
      <Feed />
    </>
  );
}

export default Home;
