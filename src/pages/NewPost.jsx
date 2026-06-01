import { useRef, useState } from 'react';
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
import PostEditor from '../components/PostEditor/index';
import { API_BASE_URL, BACKEND_BASE_URL } from '../api/api';

function NewPost({ currentUser }) {
  const [title, setTitle] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const fileInputRef = useRef(null);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    setImageFile(file);
    // Create a local preview URL so the user can see the image before submitting
    setImagePreview(file ? URL.createObjectURL(file) : null);
  };

  const handlePublish = async (content) => {
    setSnackbarMessage('');
    setIsError(false);

    if (!currentUser?.sessionId) {
      setSnackbarMessage('Please login before publishing a post.');
      setIsError(true);
      setSnackbarOpen(true);
      return;
    }

    // Use FormData instead of JSON so we can include the optional image file
    const formData = new FormData();
    formData.append('title', title);
    formData.append('body', content);
    if (imageFile) {
      formData.append('image', imageFile);
    }

    try {
      const response = await fetch(`${API_BASE_URL}/posts`, {
        method: 'POST',
        // No Content-Type header — the browser sets it automatically with the correct boundary
        headers: { 'X-Session-ID': currentUser.sessionId },
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        setSnackbarMessage(result.error || 'Unable to publish post.');
        setIsError(true);
      } else {
        setSnackbarMessage('Post published successfully.');
        setIsError(false);
        setTitle('');
        setImageFile(null);
        setImagePreview(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    } catch (err) {
      console.error(err);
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
            <Stack spacing={3}>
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
                <PostEditor onSubmit={handlePublish} />
              </Box>
              <Box>
                <Typography sx={{ mb: 1, fontWeight: 800, color: '#374151' }}>
                  Image (optional)
                </Typography>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  style={{ display: 'none' }}
                  onChange={handleImageChange}
                />
                <Button variant="outlined" onClick={() => fileInputRef.current?.click()}>
                  {imageFile ? 'Change image' : 'Upload image'}
                </Button>
                {imagePreview && (
                  <Box sx={{ mt: 2 }}>
                    <img
                      src={imagePreview}
                      alt="Preview"
                      style={{ maxWidth: '100%', maxHeight: 300, borderRadius: 8, objectFit: 'cover' }}
                    />
                  </Box>
                )}
              </Box>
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
