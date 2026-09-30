import { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { fetchPosts } from '../api/api';
import SimplePost from './SimplePost';

const POSTS_PER_PAGE = 10;

function LoginPrompt() {
  return (
    <Box sx={{ py: 8, textAlign: 'center' }}>
      <Typography variant="h6" color="text.secondary" sx={{ mb: 2 }}>
        Log in to see posts from people you follow.
      </Typography>
      <Button component={RouterLink} to="/login" variant="contained" sx={{ textTransform: 'none' }}>
        Log in
      </Button>
    </Box>
  );
}

/** One feed's pages. Remounted (via key) whenever the feed's filters or viewer change. */
function FeedPages({ userId, mode, tag, currentUser }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);
  const sentinelRef = useRef(null);
  const activeRef = useRef(true);

  const loadPage = useCallback(
    (beforeId) =>
      fetchPosts({ userId, mode, tag, beforeId, limit: POSTS_PER_PAGE })
        .then((nextPosts) => {
          if (!activeRef.current) return;
          setPosts((prev) => {
            if (!beforeId) return nextPosts;
            const seen = new Set(prev.map((post) => post.id));
            return [...prev, ...nextPosts.filter((post) => !seen.has(post.id))];
          });
          setHasMore(nextPosts.length === POSTS_PER_PAGE);
        })
        .catch((err) => {
          if (!activeRef.current) return;
          if (err.status === 401) {
            setNeedsLogin(true);
          } else {
            setError('Could not load posts. Please try again later.');
          }
          setHasMore(false);
        })
        .finally(() => {
          if (activeRef.current) {
            setLoading(false);
            setLoadingMore(false);
          }
        }),
    [userId, mode, tag],
  );

  useEffect(() => {
    activeRef.current = true;
    loadPage();
    return () => {
      activeRef.current = false;
    };
  }, [loadPage]);

  const lastId = posts.at(-1)?.id;

  useEffect(() => {
    if (loading || loadingMore || !hasMore || !lastId) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setLoadingMore(true);
          loadPage(lastId);
        }
      },
      { rootMargin: '240px' },
    );

    if (sentinelRef.current) {
      observer.observe(sentinelRef.current);
    }

    return () => observer.disconnect();
  }, [loading, loadingMore, hasMore, lastId, loadPage]);

  if (needsLogin) {
    return <LoginPrompt />;
  }

  return (
    <Box sx={{ maxWidth: 680, mx: 'auto' }}>
      {loading && posts.length === 0 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading posts" />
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
          <Stack spacing={3}>
            {posts.map((post) => (
              <SimplePost key={post.id} post={post} currentUser={currentUser} />
            ))}
          </Stack>

          <Box ref={sentinelRef} data-testid="feed-sentinel" sx={{ height: 1, mt: 2 }} />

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

function Feed({ userId, mode = 'global', tag, currentUser = null }) {
  const viewerId = currentUser?.id;

  if (mode === 'following' && !userId && !tag && !viewerId) {
    return <LoginPrompt />;
  }

  // A new key starts a fresh feed, so liked-by-me flags and follows match the viewer
  return (
    <FeedPages
      key={`${mode}|${userId ?? ''}|${tag ?? ''}|${viewerId ?? ''}`}
      userId={userId}
      mode={mode}
      tag={tag}
      currentUser={currentUser}
    />
  );
}

export default Feed;
