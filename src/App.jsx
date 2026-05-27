import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, Container } from '@mui/material';
import './App.css';
import { API_BASE_URL } from './api/api';
import TopBar from './components/TopBar';
import About from './pages/About';
import Home from './pages/Home';
import Login from './pages/Login';
import NewPost from './pages/NewPost';
import Signup from './pages/Signup';
import UserPostsPage from './pages/UserPostsPage';
import UsersPage from './pages/UsersPage';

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
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/user-posts/:userId" element={<UserPostsPage />} />
            <Route path="/about" element={<About />} />
            <Route path="/login" element={<Login onLogin={handleLogin} />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/new-post" element={<NewPost currentUser={currentUser} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Container>
      </Box>
    </>
  );
}

export default App;
