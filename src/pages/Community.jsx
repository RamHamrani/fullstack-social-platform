import { Box, Card, CardContent, Typography } from '@mui/material';

function Community() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: { xs: 2, md: 6 } }}>
      <Card
        sx={{
          width: '100%',
          maxWidth: 520,
          borderRadius: 3,
          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
        }}
      >
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h4" component="h1" sx={{ mb: 2, fontWeight: 700 }}>
            Community
          </Typography>
          <Typography variant="body1" color="text.secondary">
            TODO: Implement it already you lazy ass
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}

export default Community;
