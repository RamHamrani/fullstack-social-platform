import { useState } from 'react';
import { Box, Grid, Stack, Tab, Tabs, Typography } from '@mui/material';
import Feed from '../components/Feed';
import SuggestedUsers from '../components/SuggestedUsers';
import TrendingTopics from '../components/TrendingTopics';

function Home({ currentUser, onUserUpdate }) {
  const [mode, setMode] = useState('global');

  return (
    <Grid container spacing={4}>
      <Grid size={{ xs: 12, md: 8 }}>
        <Typography
          variant="h3"
          component="h1"
          sx={{ mb: 3, fontWeight: 700, color: 'text.primary' }}
        >
          Home
        </Typography>

        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
          <Tabs value={mode} onChange={(_, newMode) => setMode(newMode)}>
            <Tab label="Global" value="global" />
            <Tab label="Following" value="following" />
          </Tabs>
        </Box>

        <Feed mode={mode} currentUser={currentUser} />
      </Grid>

      {/* On phones and tablets the same widgets live on the Discover page instead */}
      <Grid size={{ md: 4 }} sx={{ display: { xs: 'none', md: 'block' } }}>
        <Stack spacing={3} sx={{ position: 'sticky', top: 88 }}>
          <TrendingTopics limit={5} />
          <SuggestedUsers currentUser={currentUser} onUserUpdate={onUserUpdate} />
        </Stack>
      </Grid>
    </Grid>
  );
}

export default Home;
