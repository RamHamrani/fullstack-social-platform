import { useState } from 'react';
import { Button, Card, CardContent, Typography } from '@mui/material';

function SimplePost({ post }) {
  const [expanded, setExpanded] = useState(false);

  const bodyText = post.body || '';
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
        <Typography variant="h6" component="h2" sx={{ mb: 1.5, fontWeight: 700 }}>
          {post.title}
        </Typography>
        <Typography variant="body2" color="primary" sx={{ mb: 2, fontWeight: 600 }}>
          {post.email}
        </Typography>
        <Typography
          variant="body1"
          color="text.secondary"
          sx={{
            mb: 2,
            flexGrow: 1,
            whiteSpace: 'pre-line',
            lineHeight: 1.7,
          }}
        >
          {expanded ? bodyText : previewText}
        </Typography>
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
