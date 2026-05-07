import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Grid } from '@mui/material';
import { fetchPosts } from '../api/api';
import SimplePost from './SimplePost';

const POSTS_PER_PAGE = 10;

function Feed({ userId }) {
  const [posts, setPosts] = useState([]);
  const [visibleCount, setVisibleCount] = useState(POSTS_PER_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadPosts() {
      setLoading(true);
      setError('');
      setVisibleCount(POSTS_PER_PAGE);

      const fetchedPosts = await fetchPosts();
      const nextPosts = userId
        ? fetchedPosts.filter((post) => post.userId === userId)
        : fetchedPosts;

      if (nextPosts.length === 0) {
        setError('Could not load posts. Please try again later.');
      }

      setPosts(nextPosts);
      setLoading(false);
    }

    loadPosts();
  }, [userId]);

  const visiblePosts = posts.slice(0, visibleCount);
  const hasMorePosts = visibleCount < posts.length;

  return (
    <Box>
      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}

      {!loading && error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {!loading && (
        <>
          <Grid container spacing={3}>
            {visiblePosts.map((post) => (
              <Grid key={post.id} size={{ xs: 12, md: 6 }}>
                <SimplePost post={post} />
              </Grid>
            ))}
          </Grid>

          {hasMorePosts && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
              <Button
                variant="contained"
                size="large"
                onClick={() => setVisibleCount((currentCount) => currentCount + POSTS_PER_PAGE)}
                sx={{ px: 4, textTransform: 'none' }}
              >
                Load More
              </Button>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}

export default Feed;
