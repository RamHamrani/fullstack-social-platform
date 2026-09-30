import { useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import PostEditor from '../components/PostEditor/index';
import { ApiError, createPost, fetchPostIdeas } from '../api/api';

const MAX_TITLE_LENGTH = 255;

function NewPost({ currentUser }) {
  const [title, setTitle] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [ideas, setIdeas] = useState(null);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [draft, setDraft] = useState(null);
  const fileInputRef = useRef(null);

  const showMessage = (message, error) => {
    setSnackbarMessage(message);
    setIsError(error);
    setSnackbarOpen(true);
  };

  const loadIdeas = async () => {
    setLoadingIdeas(true);
    try {
      setIdeas(await fetchPostIdeas());
    } catch (err) {
      showMessage(err instanceof ApiError ? err.message : 'Unable to contact the server.', true);
    } finally {
      setLoadingIdeas(false);
    }
  };

  const applyIdea = (idea) => {
    setTitle(idea.title);
    setDraft({ html: idea.body });
    setIdeas(null);
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    setImageFile(file);
    // Create a local preview URL so the user can see the image before submitting
    setImagePreview(file ? URL.createObjectURL(file) : null);
  };

  /** Returns true when the post was published, so the editor knows it can clear itself. */
  const handlePublish = async (content) => {
    if (!title.trim()) {
      showMessage('Please add a title.', true);
      return false;
    }

    try {
      await createPost({ title, body: content, image: imageFile });
    } catch (err) {
      showMessage(err instanceof ApiError ? err.message : 'Unable to contact the server.', true);
      return false;
    }

    showMessage('Post published successfully.', false);
    setTitle('');
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    return true;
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
              {currentUser && (
                <Box>
                  <Button variant="outlined" onClick={loadIdeas} disabled={loadingIdeas} sx={{ textTransform: 'none' }}>
                    {loadingIdeas ? 'Thinking…' : 'Suggest a post'}
                  </Button>
                  {ideas && (
                    <Stack spacing={1} sx={{ mt: 2 }}>
                      {ideas.map((idea) => (
                        <Card key={idea.text} variant="outlined">
                          <CardActionArea onClick={() => applyIdea(idea)} aria-label={`Use idea: ${idea.title}`}>
                            <CardContent sx={{ py: 1.5 }}>
                              <Typography sx={{ fontWeight: 700 }}>{idea.title}</Typography>
                              <Typography variant="body2" color="text.secondary">{idea.text}</Typography>
                            </CardContent>
                          </CardActionArea>
                        </Card>
                      ))}
                    </Stack>
                  )}
                </Box>
              )}
              <Box>
                <Typography sx={{ mb: 1, fontWeight: 800, color: '#374151' }}>Title</Typography>
                <TextField
                  placeholder="Enter post title..."
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  slotProps={{ htmlInput: { maxLength: MAX_TITLE_LENGTH } }}
                  fullWidth
                  required
                />
              </Box>
              <Box>
                <Typography sx={{ mb: 1, fontWeight: 800, color: '#374151' }}>Body</Typography>
                <PostEditor onSubmit={handlePublish} draft={draft} disabled={!currentUser} />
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
                  data-testid="image-input"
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
