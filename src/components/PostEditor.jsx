import { useState } from 'react';
import { Box, Button, TextField } from '@mui/material';

function PostEditor({ onSubmit }) {
  const [content, setContent] = useState('');

  const handlePublish = () => {
    if (!content.trim()) return;
    onSubmit(content);
    setContent('');
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <TextField
        multiline
        minRows={6}
        placeholder="Write your post content here..."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        fullWidth
      />
      <Button
        variant="contained"
        onClick={handlePublish}
        disabled={!content.trim()}
        sx={{ alignSelf: 'flex-end', textTransform: 'none', fontWeight: 700, px: 4 }}
      >
        Publish
      </Button>
    </Box>
  );
}

export default PostEditor;
