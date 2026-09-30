import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Card, CardContent, CircularProgress, Link, List, ListItem, ListItemText, Typography } from '@mui/material';
import { fetchTrending } from '../api/api';

/** The hashtags used most in the last 24 hours. */
function TrendingTopics({ limit = 10 }) {
  const [topics, setTopics] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    fetchTrending(limit)
      .then((result) => {
        if (mounted) setTopics(result);
      })
      .catch(() => {
        if (mounted) setError('Could not load trending topics.');
      });
    return () => {
      mounted = false;
    };
  }, [limit]);

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          Trending today
        </Typography>
        {error && <Typography variant="body2" color="error">{error}</Typography>}
        {topics === null && !error && <CircularProgress size={24} aria-label="Loading trending topics" sx={{ mt: 1 }} />}
        {topics?.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            No hashtags in the last 24 hours yet.
          </Typography>
        )}
        <List dense disablePadding>
          {(topics || []).map((topic, index) => (
            <ListItem key={topic.tag} disableGutters>
              <ListItemText
                primary={
                  <Link component={RouterLink} to={`/tags/${topic.tag}`} underline="hover" sx={{ fontWeight: 700 }}>
                    {index + 1}. #{topic.tag}
                  </Link>
                }
                secondary={`${topic.uses} post${topic.uses === 1 ? '' : 's'} · ${topic.authors} ${topic.authors === 1 ? 'person' : 'people'}`}
              />
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
}

export default TrendingTopics;
