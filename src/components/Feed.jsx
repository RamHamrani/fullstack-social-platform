import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, CircularProgress, Grid, Typography } from '@mui/material';
import { fetchPosts } from '../api/api';
import SimplePost from './SimplePost';

const POSTS_PER_PAGE = 10;

function Feed({ userId, mode = 'global', sessionId = null }) {
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');
  const sentinelRef = useRef(null);

  const loadPage = useCallback(
    async (nextPage, replace = false) => {
      try {
        if (nextPage === 1) {
          setLoading(true);
          setError('');
        } else {
          setLoadingMore(true);
        }

        const nextPosts = await fetchPosts(userId, nextPage, POSTS_PER_PAGE, mode, sessionId);

        if (replace) {
          setPosts(nextPosts);
        } else {
          setPosts((prev) => [...prev, ...nextPosts]);
        }

        setHasMore(nextPosts.length === POSTS_PER_PAGE);
      } catch {
        setError('Could not load posts. Please try again later.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [userId, mode, sessionId],
  );

  useEffect(() => {
    setPosts([]);
    setPage(1);
    setHasMore(true);
    setError('');
    loadPage(1, true);
  }, [userId, mode, loadPage]);

  useEffect(() => {
    if (page === 1) return;
    loadPage(page);
  }, [page, loadPage]);

  useEffect(() => {
    if (loading || loadingMore || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setPage((currentPage) => currentPage + 1);
        }
      },
      { rootMargin: '240px' },
    );

    const sentinel = sentinelRef.current;
    if (sentinel) {
      observer.observe(sentinel);
    }

    return () => observer.disconnect();
  }, [loading, loadingMore, hasMore]);

  return (
    <Box>
      {loading && posts.length === 0 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}

      {!loading && error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {!loading && posts.length === 0 && !error && (
        <Box sx={{ py: 8, textAlign: 'center' }}>
          <Typography variant="h6" color="text.secondary">
            No posts found.
          </Typography>
        </Box>
      )}

      {posts.length > 0 && (
        <>
          <Grid container spacing={3}>
            {posts.map((post) => (
              <Grid key={post.id} size={{ xs: 12, md: 6 }}>
                <SimplePost post={post} />
              </Grid>
            ))}
          </Grid>

          <Box ref={sentinelRef} sx={{ height: 1, mt: 2 }} />

          {(loadingMore || hasMore) && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              {loadingMore ? <CircularProgress size={28} /> : <Typography color="text.secondary">Scroll to load more...</Typography>}
            </Box>
          )}
        </>
      )}
    </Box>
  );
}

export default Feed;
