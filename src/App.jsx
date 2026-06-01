import { useState, useEffect, lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, Container, Typography } from '@mui/material';
import './App.css';
import { API_BASE_URL } from './api/api';
import TopBar from './components/TopBar';

const About = lazy(() => import('./pages/About'));
const Community = lazy(() => import('./pages/Community'));
const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const NewPost = lazy(() => import('./pages/NewPost'));
const Signup = lazy(() => import('./pages/Signup'));
const UserPostsPage = lazy(() => import('./pages/UserPostsPage'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));

function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    const storedUser = localStorage.getItem('currentUser');
    if (!storedUser) {
      return null;
    }

    try {
      return JSON.parse(storedUser);
    } catch {
      localStorage.removeItem('currentUser');
      return null;
    }
  });

  const handleLogin = (user) => {
    setCurrentUser(user);
    localStorage.setItem('currentUser', JSON.stringify(user));
  };

  // Ensure stored currentUser has latest avatar fields
  useEffect(() => {
    let mounted = true;

    async function refreshUser() {
      if (!currentUser || currentUser.avatar_seed) return;

      try {
        const res = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(currentUser.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        const merged = { ...currentUser, avatar_seed: data.avatar_seed, avatar_style: data.avatar_style };
        if (mounted) {
          setCurrentUser(merged);
          localStorage.setItem('currentUser', JSON.stringify(merged));
        }
      } catch {
        // ignore
      }
    }

    refreshUser();

    return () => {
      mounted = false;
    };
  }, [currentUser]);

  const handleLogout = async () => {
    if (currentUser?.sessionId) {
      await fetch(`${API_BASE_URL}/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: currentUser.sessionId }),
      });
    }

    localStorage.removeItem('currentUser');
    setCurrentUser(null);
  };

  return (
    <>
      <TopBar currentUser={currentUser} onLogout={handleLogout} />
      <Box component="main" className="page-shell">
        <Container maxWidth="lg">
          <Suspense
            fallback={
              <Box sx={{ py: 8, textAlign: 'center' }}>
                <Typography variant="h6" color="text.secondary">
                  Loading page...
                </Typography>
              </Box>
            }
          >
            <Routes>
              <Route path="/" element={<Home currentUser={currentUser} />} />
              <Route path="/users" element={<UsersPage currentUser={currentUser} onUserUpdate={setCurrentUser} />} />
              <Route path="/user-profile/:userId" element={<UserProfilePage currentUser={currentUser} onUserUpdate={setCurrentUser} />} />
              <Route path="/user-posts/:userId" element={<UserPostsPage currentUser={currentUser} onUserUpdate={setCurrentUser} />} />
              <Route path="/community" element={<Community />} />
              <Route path="/about" element={<About currentUser={currentUser} onUserUpdate={setCurrentUser} />} />
              <Route path="/login" element={<Login onLogin={handleLogin} />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/new-post" element={<NewPost currentUser={currentUser} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Container>
      </Box>
    </>
  );
}

export default App;
