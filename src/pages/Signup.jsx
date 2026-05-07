import { useState } from 'react';
import { Box, Button, Card, CardContent, Link, Stack, TextField, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';

function Signup() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const navigate = useNavigate();

  const handleSubmit = (event) => {
    event.preventDefault();
    console.log({ email, password, repeatPassword });
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', pt: { xs: 5, md: 8 } }}>
      <Card
        sx={{
          width: '100%',
          maxWidth: 420,
          borderRadius: 3,
          border: '1px solid #d9dee8',
          boxShadow: '0 14px 35px rgba(15, 23, 42, 0.1)',
        }}
      >
        <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
          <Typography variant="h4" component="h1" align="center" sx={{ mb: 1, fontWeight: 800 }}>
            Create Account
          </Typography>
          <Typography variant="body2" align="center" color="text.secondary" sx={{ mb: 4 }}>
            Sign up for a new account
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
            <Box>
              <Typography sx={{ mb: 1, fontWeight: 800, color: '#4b5563' }}>Repeat Password</Typography>
              <TextField
                placeholder="********"
                type="password"
                value={repeatPassword}
                onChange={(event) => setRepeatPassword(event.target.value)}
                fullWidth
              />
            </Box>
            <Button
              type="submit"
              variant="contained"
              size="large"
              sx={{ mt: 2, py: 1.4, fontWeight: 800, bgcolor: '#635ff2', textTransform: 'none' }}
            >
              Sign Up
            </Button>
            <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ pt: 2 }}>
              Already have an account?
              <br />
              <Link component="button" type="button" onClick={() => navigate('/login')}>
                Login
              </Link>
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}

export default Signup;
