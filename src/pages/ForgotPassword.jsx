import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Link, Stack, TextField, Typography } from '@mui/material';
import { ApiError, requestPasswordReset } from '../api/api';

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState({ sending: false, error: '', done: '' });

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      setStatus({ sending: false, error: 'Email is required.', done: '' });
      return;
    }

    setStatus({ sending: true, error: '', done: '' });
    try {
      const result = await requestPasswordReset(email.trim());
      setStatus({ sending: false, error: '', done: result.message });
    } catch (err) {
      setStatus({ sending: false, error: err instanceof ApiError ? err.message : 'Unable to contact the server.', done: '' });
    }
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', pt: { xs: 5, md: 8 } }}>
      <Card sx={{ width: '100%', maxWidth: 400, borderRadius: 3, border: '1px solid #d9dee8' }}>
        <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
          <Typography variant="h4" component="h1" align="center" sx={{ mb: 1, fontWeight: 800 }}>
            Forgot password
          </Typography>
          <Typography variant="body2" align="center" color="text.secondary" sx={{ mb: 4 }}>
            We will email you a link to choose a new password.
          </Typography>

          {status.done ? (
            <Alert severity="success">{status.done}</Alert>
          ) : (
            <Stack component="form" spacing={2.5} onSubmit={handleSubmit}>
              <TextField
                label="Email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                fullWidth
                autoComplete="email"
              />
              {status.error && <Alert severity="error">{status.error}</Alert>}
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={status.sending}
                sx={{ py: 1.4, fontWeight: 800, textTransform: 'none' }}
              >
                {status.sending ? 'Sending…' : 'Send reset link'}
              </Button>
            </Stack>
          )}

          <Typography variant="body2" align="center" sx={{ mt: 3 }}>
            <Link component={RouterLink} to="/login">Back to login</Link>
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}

export default ForgotPassword;
