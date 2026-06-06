import { useState } from 'react';
import { Avatar, Button, Card, CardContent, Typography, Box } from '@mui/material';
import { getAvatarUrl, BACKEND_BASE_URL } from '../api/api';

function getTimeAgo(timestamp) {
  if (!timestamp) {
    return '';
  }

  const then = new Date(timestamp).getTime();
  const now = Date.now();
  const seconds = Math.floor((now - then) / 1000);

  if (seconds < 60) {
    return 'Just now';
  }

  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  }

  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  }

  const days = Math.floor(seconds / 86400);
  if (days < 7) {
    return `${days} day${days === 1 ? '' : 's'} ago`;
  }

  return new Date(timestamp).toLocaleDateString();
}

function SimplePost({ post }) {
  const [expanded, setExpanded] = useState(false);

  const bodyText = post.body || '';
  const isHtml = bodyText.trim().startsWith('<');
  const previewText =
    bodyText.length > 140 ? `${bodyText.slice(0, 140).trim()}...` : bodyText;

  return (
    <Card
      sx={{
        height: '100%',
        borderRadius: 3,
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
      }}
    >
      <CardContent sx={{ p: 3, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1.5 }}>
          <Avatar
            src={getAvatarUrl(post)}
            alt={post.userName || post.email}
          />
          <Box>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
              {post.title}
            </Typography>
            <Typography variant="body2" color="primary" sx={{ fontWeight: 600 }}>
              {post.email}
            </Typography>
            {post.createdAt && (
              <Typography variant="caption" color="text.secondary">
                {getTimeAgo(post.createdAt)}
              </Typography>
            )}
          </Box>
        </Box>
        {isHtml ? (
          <Box
            sx={{
              mb: 2,
              flexGrow: 1,
              color: 'text.secondary',
              lineHeight: 1.7,
              fontSize: '1rem',
              ...(!expanded && {
                overflow: 'hidden',
                display: '-webkit-box',
                WebkitLineClamp: 5,
                WebkitBoxOrient: 'vertical',
              }),
              '& p': { margin: '0 0 0.5em 0' },
              '& p:last-child': { marginBottom: 0 },
              '& strong, & b': { fontWeight: 700 },
              '& em, & i': { fontStyle: 'italic' },
              '& a': { color: 'primary.main', textDecoration: 'underline' },
            }}
            dangerouslySetInnerHTML={{ __html: bodyText }}
          />
        ) : (
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{ mb: 2, flexGrow: 1, whiteSpace: 'pre-line', lineHeight: 1.7 }}
          >
            {expanded ? bodyText : previewText}
          </Typography>
        )}
        {post.image_url && (
          <Box sx={{ mb: 2 }}>
            <img
              src={`${BACKEND_BASE_URL}${post.image_url}`}
              alt="Post attachment"
              style={{ maxWidth: '100%', borderRadius: 8, objectFit: 'cover' }}
            />
          </Box>
        )}
        <Button
          variant="contained"
          onClick={() => setExpanded((currentValue) => !currentValue)}
          sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
        >
          {expanded ? 'Show Less' : 'Read More'}
        </Button>
      </CardContent>
    </Card>
  );
}

export default SimplePost;
