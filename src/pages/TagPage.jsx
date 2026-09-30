import { useParams } from 'react-router-dom';
import { Typography } from '@mui/material';
import Feed from '../components/Feed';

function TagPage({ currentUser }) {
  const tag = (useParams().tag || '').toLowerCase();

  return (
    <>
      <Typography variant="h3" component="h1" sx={{ mb: 3, fontWeight: 700, overflowWrap: 'anywhere' }}>
        #{tag}
      </Typography>
      <Feed tag={tag} currentUser={currentUser} />
    </>
  );
}

export default TagPage;
