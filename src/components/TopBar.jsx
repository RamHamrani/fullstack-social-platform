import { AppBar, Box, Button, Toolbar, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';

function TopBar({ currentUser, onLogout }) {
  const navigate = useNavigate();

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: 'transparent',
        background: 'linear-gradient(90deg, #5f6df2 0%, #7d55f3 100%)',
        borderRadius: { xs: 0, sm: 1 },
        boxShadow: '0 10px 24px rgba(91, 99, 232, 0.18)',
      }}
    >
      <Toolbar sx={{ gap: 3, minHeight: { xs: 58, sm: 72 } }}>
        <Typography
          variant="h6"
          component="button"
          onClick={() => navigate('/')}
          sx={{
            border: 0,
            p: 0,
            color: 'inherit',
            bgcolor: 'transparent',
            cursor: 'pointer',
            fontWeight: 700,
            letterSpacing: 0,
            textAlign: 'left',
          }}
        >
          MyApp
        </Typography>

        {currentUser && (
          <Button
            variant="contained"
            onClick={() => navigate('/new-post')}
            sx={{
              bgcolor: '#ffc107',
              color: '#111827',
              borderRadius: 999,
              px: { xs: 1.5, sm: 3 },
              py: 1,
              fontWeight: 800,
              textTransform: 'none',
              boxShadow: 'none',
              '&:hover': {
                bgcolor: '#ffca28',
                boxShadow: 'none',
              },
            }}
          >
            + New Post
          </Button>
        )}

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: { xs: 0.5, sm: 2 },
            ml: 'auto',
          }}
        >
          <Button color="inherit" onClick={() => navigate('/')} sx={{ textTransform: 'none' }}>
            Home
          </Button>
          <Button color="inherit" onClick={() => navigate('/users')} sx={{ textTransform: 'none' }}>
            Users
          </Button>
          <Button color="inherit" onClick={() => navigate('/about')} sx={{ textTransform: 'none' }}>
            About
          </Button>

          {currentUser ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
              <Typography
                variant="body2"
                sx={{ display: { xs: 'none', sm: 'block' }, fontWeight: 600 }}
              >
                {currentUser.email}
              </Typography>
              <Button
                onClick={onLogout}
                sx={{
                  minWidth: 0,
                  justifyContent: 'flex-start',
                  p: 0,
                  color: '#ffc107',
                  fontWeight: 800,
                  textTransform: 'none',
                }}
              >
                Logout
              </Button>
            </Box>
          ) : (
            <Button color="inherit" onClick={() => navigate('/login')} sx={{ textTransform: 'none' }}>
              Login
            </Button>
          )}
        </Box>
      </Toolbar>
    </AppBar>
  );
}

export default TopBar;
