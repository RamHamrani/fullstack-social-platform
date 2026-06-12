import { AppBar, Avatar, Box, Button, Toolbar, Typography } from '@mui/material';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import PeopleRoundedIcon from '@mui/icons-material/PeopleRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import { useNavigate, useLocation } from 'react-router-dom';
import { getAvatarUrl } from '../api/api';

function TopBar({ currentUser, onLogout }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const navColor = (path) => pathname === path ? '#000000' : '#8e8e8e';

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: '#ffffff',
        borderBottom: '1px solid #dbdbdb',
        color: '#262626',
      }}
    >
      <Toolbar sx={{ gap: 3, minHeight: { xs: 58, sm: 64 } }}>
        <Typography
          variant="h6"
          component="button"
          onClick={() => navigate('/')}
          sx={{
            border: 0,
            p: 0,
            color: '#262626',
            bgcolor: 'transparent',
            cursor: 'pointer',
            fontWeight: 800,
            letterSpacing: '-0.5px',
            fontSize: '1.2rem',
            textAlign: 'left',
          }}
        >
          Sportzy
        </Typography>

        {currentUser && (
          <Button
            variant="contained"
            onClick={() => navigate('/new-post')}
            sx={{
              bgcolor: '#262626',
              color: '#ffffff',
              borderRadius: 999,
              px: { xs: 1.5, sm: 2.5 },
              py: 0.75,
              fontWeight: 700,
              fontSize: '0.85rem',
              textTransform: 'none',
              boxShadow: 'none',
              '&:hover': {
                bgcolor: '#000000',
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
          <Button
            color="inherit"
            onClick={() => navigate('/')}
            sx={{ textTransform: 'none', minWidth: 0, p: 0.5, borderRadius: 2, color: navColor('/'), '&:hover': { bgcolor: '#f5f5f5' } }}
            aria-label="Home"
          >
            <HomeRoundedIcon sx={{ fontSize: 28 }} />
          </Button>
          <Button
            color="inherit"
            onClick={() => navigate('/users')}
            sx={{ textTransform: 'none', minWidth: 0, p: 0.5, borderRadius: 2, color: navColor('/users'), '&:hover': { bgcolor: '#f5f5f5' } }}
            aria-label="Users"
          >
            <SearchRoundedIcon sx={{ fontSize: 28 }} />
          </Button>
          <Button
            color="inherit"
            onClick={() => navigate('/community')}
            sx={{ textTransform: 'none', minWidth: 0, p: 0.5, borderRadius: 2, color: navColor('/community'), '&:hover': { bgcolor: '#f5f5f5' } }}
            aria-label="Community"
            title="Community"
          >
            <PeopleRoundedIcon sx={{ fontSize: 28 }} />
          </Button>
          <Button
            color="inherit"
            onClick={() => navigate('/profile')}
            sx={{ textTransform: 'none', minWidth: 0, p: 0.5, borderRadius: 2, color: navColor('/profile'), '&:hover': { bgcolor: '#f5f5f5' } }}
            aria-label="Profile"
            title="Profile"
          >
            <PersonRoundedIcon sx={{ fontSize: 28 }} />
          </Button>

          {currentUser ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography
                variant="body2"
                sx={{ display: { xs: 'none', sm: 'block' }, fontWeight: 500, color: '#262626', fontSize: '0.8rem' }}
              >
                {currentUser.email}
              </Typography>
              <Avatar
                src={getAvatarUrl(currentUser)}
                sx={{ width: 32, height: 32, cursor: 'pointer' }}
              />
              <Button
                onClick={onLogout}
                sx={{
                  minWidth: 0,
                  p: 0,
                  color: '#8e8e8e',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  textTransform: 'none',
                  '&:hover': { color: '#262626', bgcolor: 'transparent' },
                }}
              >
                Logout
              </Button>
            </Box>
          ) : (
            <Button
              onClick={() => navigate('/login')}
              sx={{ textTransform: 'none', color: '#262626', fontWeight: 600, fontSize: '0.85rem' }}
            >
              Login
            </Button>
          )}
        </Box>
      </Toolbar>
    </AppBar>
  );
}

export default TopBar;
