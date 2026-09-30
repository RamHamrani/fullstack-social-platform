import { useLocation, useNavigate } from 'react-router-dom';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import AddBoxRoundedIcon from '@mui/icons-material/AddBoxRounded';
import ExploreRoundedIcon from '@mui/icons-material/ExploreRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';

const ITEMS = [
  { label: 'Home', path: '/', icon: <HomeRoundedIcon /> },
  { label: 'Search', path: '/users', icon: <SearchRoundedIcon /> },
  { label: 'Post', path: '/new-post', icon: <AddBoxRoundedIcon />, needsLogin: true },
  { label: 'Discover', path: '/community', icon: <ExploreRoundedIcon /> },
  { label: 'Profile', path: '/profile', icon: <PersonRoundedIcon /> },
];

/** Phone-only navigation fixed to the bottom of the screen; the TopBar shows these links on larger screens. */
function BottomNav({ currentUser }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const items = ITEMS.filter((item) => !item.needsLogin || currentUser);
  const active = items.some((item) => item.path === pathname) ? pathname : false;

  return (
    <Paper
      component="nav"
      aria-label="Main navigation"
      elevation={8}
      sx={{
        display: { xs: 'block', sm: 'none' },
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        pb: 'env(safe-area-inset-bottom)',
      }}
    >
      <BottomNavigation value={active} onChange={(_, path) => navigate(path)}>
        {items.map((item) => (
          <BottomNavigationAction key={item.path} label={item.label} value={item.path} icon={item.icon} />
        ))}
      </BottomNavigation>
    </Paper>
  );
}

export default BottomNav;
