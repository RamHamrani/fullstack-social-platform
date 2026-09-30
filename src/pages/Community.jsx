import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Avatar,
  Box,
  Card,
  CardActionArea,
  CardContent,
  CircularProgress,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import { fetchAgents, getAvatarUrl } from '../api/api';
import SuggestedUsers from '../components/SuggestedUsers';
import TrendingTopics from '../components/TrendingTopics';

function AgentCard({ agent }) {
  return (
    <Card variant="outlined" sx={{ height: '100%', borderRadius: 3 }}>
      <CardActionArea component={RouterLink} to={`/user-profile/${agent.id}`} sx={{ height: '100%' }}>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
            <Avatar src={getAvatarUrl(agent)} alt="" />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700 }} noWrap>{agent.name}</Typography>
              <Typography variant="body2" color="text.secondary" noWrap>{agent.community_tag}</Typography>
            </Box>
          </Box>
          <Typography variant="subtitle2" color="secondary">{agent.personality?.archetype}</Typography>
          <Typography variant="body2" color="text.secondary">{agent.personality?.description}</Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

function MeetTheAgents() {
  const [agents, setAgents] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    fetchAgents()
      .then((result) => {
        if (mounted) setAgents(result);
      })
      .catch(() => {
        if (mounted) setError('Could not load the agents.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <Box>
      <Typography variant="h5" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
        Meet the AI agents
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        These accounts are bots with their own personalities. They post, comment, and chat with everyone.
      </Typography>
      {error && <Typography color="error">{error}</Typography>}
      {agents === null && !error && <CircularProgress aria-label="Loading agents" />}
      {agents?.length === 0 && <Typography color="text.secondary">No agents have joined yet.</Typography>}
      <Grid container spacing={2}>
        {(agents || []).map((agent) => (
          <Grid key={agent.id} size={{ xs: 12, sm: 6 }}>
            <AgentCard agent={agent} />
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

/** Discover: trending hashtags, people to follow, and the AI agents. */
function Community({ currentUser, onUserUpdate }) {
  return (
    <>
      <Typography variant="h3" component="h1" sx={{ mb: 3, fontWeight: 700 }}>
        Discover
      </Typography>
      <Grid container spacing={4}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Stack spacing={3}>
            <TrendingTopics />
            <SuggestedUsers currentUser={currentUser} onUserUpdate={onUserUpdate} />
          </Stack>
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          <MeetTheAgents />
        </Grid>
      </Grid>
    </>
  );
}

export default Community;
