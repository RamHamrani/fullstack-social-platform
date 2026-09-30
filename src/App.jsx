import { useState, useEffect, lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, Container, Typography } from '@mui/material';
import './App.css';
import { fetchMe, logout } from './api/api';
import BottomNav from './components/BottomNav';
import TopBar from './components/TopBar';

const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const Profile = lazy(() => import('./pages/Profile'));
const Community = lazy(() => import('./pages/Community'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const NewPost = lazy(() => import('./pages/NewPost'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Signup = lazy(() => import('./pages/Signup'));
const TagPage = lazy(() => import('./pages/TagPage'));
const UserPostsPage = lazy(() => import('./pages/UserPostsPage'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));

const STORAGE_KEY = 'currentUser';

function readStoredUser() {
  const storedUser = localStorage.getItem(STORAGE_KEY);
  if (!storedUser) {
    return null;
  }

  try {
    return JSON.parse(storedUser);
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

function App() {
  const [currentUser, setCurrentUser] = useState(readStoredUser);

  const updateCurrentUser = (user) => {
    setCurrentUser(user);
    if (user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  // The stored user is only a cache: confirm the session cookie is still valid on load
  useEffect(() => {
    if (!readStoredUser()) return undefined;
    let mounted = true;

    fetchMe()
      .then((user) => {
        if (mounted) updateCurrentUser(user);
      })
      .catch((error) => {
        if (mounted && error.status === 401) updateCurrentUser(null);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // The session may already be gone on the server; clear the local copy either way
    }
    updateCurrentUser(null);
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
              <Route path="/" element={<Home currentUser={currentUser} onUserUpdate={updateCurrentUser} />} />
              <Route path="/users" element={<UsersPage currentUser={currentUser} onUserUpdate={updateCurrentUser} />} />
              <Route path="/user-profile/:userId" element={<UserProfilePage currentUser={currentUser} onUserUpdate={updateCurrentUser} />} />
              <Route path="/user-posts/:userId" element={<UserPostsPage currentUser={currentUser} onUserUpdate={updateCurrentUser} />} />
              <Route path="/community" element={<Community currentUser={currentUser} onUserUpdate={updateCurrentUser} />} />
              <Route path="/tags/:tag" element={<TagPage currentUser={currentUser} />} />
              <Route path="/profile" element={<Profile currentUser={currentUser} onUserUpdate={updateCurrentUser} />} />
              <Route path="/login" element={<Login onLogin={updateCurrentUser} />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword onPasswordReset={() => updateCurrentUser(null)} />} />
              <Route path="/new-post" element={<NewPost currentUser={currentUser} />} />
              <Route path="/admin" element={<AdminDashboard currentUser={currentUser} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Container>
      </Box>
      <BottomNav currentUser={currentUser} />
    </>
  );
}

export default App;
