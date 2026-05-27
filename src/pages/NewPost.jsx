import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { API_BASE_URL } from '../api/api';

function NewPost({ currentUser }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [isError, setIsError] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSnackbarMessage('');
    setIsError(false);

    if (!currentUser?.sessionId) {
      setSnackbarMessage('Please login before publishing a post.');
      setIsError(true);
      setSnackbarOpen(true);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-ID': currentUser.sessionId,
        },
        body: JSON.stringify({ title, body }),
      });

      const result = await response.json();

      if (!response.ok) {
        setSnackbarMessage(result.error || 'Unable to publish post.');
        setIsError(true);
      } else {
        setSnackbarMessage('Post published successfully.');
        setIsError(false);
        setTitle('');
        setBody('');
      }
    } catch {
      setSnackbarMessage('Unable to contact the server.');
      setIsError(true);
    } finally {
      setSnackbarOpen(true);
    }
  };

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'center', pt: { xs: 4, md: 7 } }}>
        <Card
          sx={{
            width: '100%',
            maxWidth: 720,
            borderRadius: 3,
            border: '1px solid #d9dee8',
            boxShadow: '0 14px 35px rgba(15, 23, 42, 0.12)',
          }}
        >
          <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
            <Typography
              variant="h3"
              component="h1"
              align="center"
              sx={{ mb: 5, fontWeight: 800, color: '#172033' }}
            >
              Create New Post
            </Typography>
            {!currentUser && (
              <Alert severity="info" sx={{ mb: 3 }}>
                You must be logged in to publish a post.
              </Alert>
            )}
            <Stack component="form" spacing={3} onSubmit={handleSubmit}>
              <Box>
                <Typography sx={{ mb: 1, fontWeight: 800, color: '#374151' }}>Title</Typography>
                <TextField
                  placeholder="Enter post title..."
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  fullWidth
                  required
                />
              </Box>
              <Box>
                <Typography sx={{ mb: 1, fontWeight: 800, color: '#374151' }}>Body</Typography>
                <TextField
                  placeholder="Write your post content here..."
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  fullWidth
                  required
                  multiline
                  minRows={12}
                />
              </Box>
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={!currentUser}
                sx={{
                  mt: 3,
                  py: 1.5,
                  fontSize: 18,
                  fontWeight: 800,
                  bgcolor: '#6068b8',
                  textTransform: 'none',
                  '&:hover': { bgcolor: '#535ca9' },
                }}
              >
                Publish
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={3000}
        onClose={() => setSnackbarOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={isError ? 'error' : 'success'} onClose={() => setSnackbarOpen(false)}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </>
  );
}

export default NewPost;
