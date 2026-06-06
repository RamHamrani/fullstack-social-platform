import { useState } from 'react';
import { Box, Button, Card, CardContent, Divider, Stack, TextField, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../api/api';

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || 'Login failed.');
        return;
      }

      onLogin({
        email: result.user.email,
        name: result.user.name,
        id: result.user.id,
        avatar_seed: result.user.avatar_seed,
        avatar_style: result.user.avatar_style,
        profile_picture: result.user.profile_picture,
        stats: result.user.stats,
        bio: result.user.bio,
        community_tag: result.user.community_tag,
      });
      navigate('/');
    } catch {
      setError('Unable to contact the server.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', pt: { xs: 5, md: 8 } }}>
      <Card
        sx={{
          width: '100%',
          maxWidth: 400,
          borderRadius: 3,
          border: '1px solid #d9dee8',
          boxShadow: '0 14px 35px rgba(15, 23, 42, 0.1)',
        }}
      >
        <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
          <Typography variant="h4" component="h1" align="center" sx={{ mb: 1, fontWeight: 800 }}>
            Welcome Back
          </Typography>
          <Typography variant="body2" align="center" color="text.secondary" sx={{ mb: 5 }}>
            Sign in to your account
          </Typography>
          <Stack component="form" spacing={2.5} onSubmit={handleSubmit}>
            <Box>
              <Typography sx={{ mb: 1, fontWeight: 800, color: '#4b5563' }}>Email</Typography>
              <TextField
                placeholder="you@example.com"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                fullWidth
              />
            </Box>
            <Box>
              <Typography sx={{ mb: 1, fontWeight: 800, color: '#4b5563' }}>Password</Typography>
              <TextField
                placeholder="********"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                fullWidth
              />
            </Box>
            {error && (
              <Typography color="error" variant="body2" sx={{ textAlign: 'center' }}>
                {error}
              </Typography>
            )}
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={isLoading}
              sx={{ py: 1.4, fontWeight: 800, bgcolor: '#635ff2', textTransform: 'none' }}
            >
              {isLoading ? 'Signing in…' : 'Login'}
            </Button>
            <Divider sx={{ color: 'text.secondary', fontSize: 13 }}>OR</Divider>
            <Button
              variant="outlined"
              size="large"
              onClick={() => navigate('/signup')}
              sx={{
                py: 1.25,
                borderWidth: 2,
                fontWeight: 800,
                color: '#635ff2',
                borderColor: '#635ff2',
                textTransform: 'none',
              }}
            >
              Sign Up
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}

export default Login;
