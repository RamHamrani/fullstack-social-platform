import { useState } from 'react';
import { Box, Tab, Tabs, Typography } from '@mui/material';
import Feed from '../components/Feed';

function Home({ currentUser }) {
  const [mode, setMode] = useState('global');
  const sessionId = currentUser?.sessionId ?? null;

  return (
    <>
      <Typography
        variant="h3"
        component="h1"
        sx={{ mb: 3, fontWeight: 700, color: 'text.primary' }}
      >
        Home page
      </Typography>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={mode} onChange={(_, newMode) => setMode(newMode)}>
          <Tab label="Global" value="global" />
          <Tab label="Following" value="following" />
        </Tabs>
      </Box>

      <Feed mode={mode} sessionId={sessionId} />
    </>
  );
}

export default Home;
