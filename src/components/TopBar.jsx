import { AppBar, Avatar, Box, Button, Toolbar, Typography } from '@mui/material';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ExploreRoundedIcon from '@mui/icons-material/ExploreRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import { useNavigate, useLocation } from 'react-router-dom';
import { getAvatarUrl } from '../api/api';

// On phones these links move to the bottom navigation bar
const NAV_LINKS = [
  { path: '/', label: 'Home', icon: HomeRoundedIcon },
  { path: '/users', label: 'Users', icon: SearchRoundedIcon },
  { path: '/community', label: 'Discover', icon: ExploreRoundedIcon },
  { path: '/profile', label: 'Profile', icon: PersonRoundedIcon },
];

function NavIconButton({ path, label, icon: Icon, pathname, onNavigate, sx }) {
  return (
    <Button
      color="inherit"
      onClick={() => onNavigate(path)}
      sx={{
        textTransform: 'none',
        minWidth: 0,
        p: 0.5,
        borderRadius: 2,
        color: pathname === path ? '#000000' : '#8e8e8e',
        '&:hover': { bgcolor: '#f5f5f5' },
        ...sx,
      }}
      aria-label={label}
      title={label}
      aria-current={pathname === path ? 'page' : undefined}
    >
      <Icon sx={{ fontSize: 28 }} />
    </Button>
  );
}

function TopBar({ currentUser, onLogout }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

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
      <Toolbar sx={{ gap: { xs: 1.5, sm: 3 }, minHeight: { xs: 56, sm: 64 } }}>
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
              display: { xs: 'none', sm: 'inline-flex' },
              bgcolor: '#262626',
              color: '#ffffff',
              borderRadius: 999,
              px: 2.5,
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
            gap: { xs: 1, sm: 2 },
            ml: 'auto',
          }}
        >
          {NAV_LINKS.map((link) => (
            <NavIconButton
              key={link.path}
              {...link}
              pathname={pathname}
              onNavigate={navigate}
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            />
          ))}
          {currentUser?.role === 'admin' && (
            <NavIconButton
              path="/admin"
              label="Admin Dashboard"
              icon={AdminPanelSettingsRoundedIcon}
              pathname={pathname}
              onNavigate={navigate}
            />
          )}

          {currentUser ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography
                variant="body2"
                sx={{ display: { xs: 'none', md: 'block' }, fontWeight: 500, color: '#262626', fontSize: '0.8rem' }}
              >
                {currentUser.community_tag}
              </Typography>
              <Avatar
                src={getAvatarUrl(currentUser)}
                alt=""
                onClick={() => navigate('/profile')}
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
