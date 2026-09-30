import { useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Link, Stack, TextField, Typography } from '@mui/material';
import { ApiError, resetPassword } from '../api/api';

const MIN_PASSWORD_LENGTH = 8;

function ResetPassword({ onPasswordReset }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [status, setStatus] = useState({ saving: false, error: '' });

  if (!token) {
    return (
      <Alert severity="error" sx={{ maxWidth: 480, mx: 'auto' }}>
        This reset link is missing its token. <Link component={RouterLink} to="/forgot-password">Request a new link</Link>.
      </Alert>
    );
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setStatus({ saving: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
      return;
    }
    if (password !== repeatPassword) {
      setStatus({ saving: false, error: 'Passwords do not match.' });
      return;
    }

    setStatus({ saving: true, error: '' });
    try {
      await resetPassword(token, password);
      // Every session ended on the server, so drop any stored login on this device too
      onPasswordReset?.();
      navigate('/login', { state: { message: 'Password changed. Please log in with your new password.' } });
    } catch (err) {
      setStatus({ saving: false, error: err instanceof ApiError ? err.message : 'Unable to contact the server.' });
    }
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', pt: { xs: 5, md: 8 } }}>
      <Card sx={{ width: '100%', maxWidth: 400, borderRadius: 3, border: '1px solid #d9dee8' }}>
        <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
          <Typography variant="h4" component="h1" align="center" sx={{ mb: 4, fontWeight: 800 }}>
            Choose a new password
          </Typography>
          <Stack component="form" spacing={2.5} onSubmit={handleSubmit}>
            <TextField
              label="New password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              fullWidth
              autoComplete="new-password"
            />
            <TextField
              label="Repeat new password"
              type="password"
              value={repeatPassword}
              onChange={(event) => setRepeatPassword(event.target.value)}
              fullWidth
              autoComplete="new-password"
            />
            {status.error && (
              <Alert severity="error">
                {status.error}{' '}
                {status.error.includes('expired') && (
                  <Link component={RouterLink} to="/forgot-password">Request a new link</Link>
                )}
              </Alert>
            )}
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={status.saving}
              sx={{ py: 1.4, fontWeight: 800, textTransform: 'none' }}
            >
              {status.saving ? 'Saving…' : 'Change password'}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}

export default ResetPassword;
