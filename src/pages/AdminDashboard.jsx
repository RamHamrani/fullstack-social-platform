import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  CircularProgress,
  Link,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { ApiError, admin } from '../api/api';
import { timeAgo } from '../utils/timeAgo';

function errorText(err) {
  return err instanceof ApiError ? err.message : 'Unable to contact the server.';
}

/** Loads a list once on mount and exposes helpers to update it after moderator actions. */
function useAdminList(load) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    load()
      .then((result) => {
        if (mounted) setItems(result);
      })
      .catch((err) => {
        if (mounted) setError(errorText(err));
      });
    return () => {
      mounted = false;
    };
  }, [load]);

  const act = async (action, update) => {
    setError('');
    try {
      await action();
      setItems(update);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return { items, error, act };
}

/** Error, loading, and empty messages shared by every dashboard tab. */
function ListState({ items, error, empty }) {
  return (
    <>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {items === null && !error && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress aria-label="Loading" />
        </Box>
      )}
      {items?.length === 0 && <Typography color="text.secondary" sx={{ py: 4 }}>{empty}</Typography>}
    </>
  );
}

function UserLink({ user }) {
  return (
    <Link component={RouterLink} to={`/user-profile/${user.id}`} underline="hover" sx={{ fontWeight: 700 }}>
      {user.name} ({user.community_tag})
    </Link>
  );
}

function ReportsTab() {
  const { items, error, act } = useAdminList(admin.reports);

  const dismiss = (report) =>
    act(() => admin.dismissReports(report.post_id), (prev) => prev.filter((r) => r.post_id !== report.post_id));

  const remove = (report) => {
    if (!window.confirm(`Delete "${report.title}"? This cannot be undone.`)) return;
    act(() => admin.deletePost(report.post_id), (prev) => prev.filter((r) => r.post_id !== report.post_id));
  };

  const banAuthor = (report) => {
    if (!window.confirm(`Ban ${report.author.name}? They will be logged out and their posts hidden.`)) return;
    act(
      () => admin.setBanned(report.author.id, true),
      (prev) => prev.map((r) => (r.author.id === report.author.id ? { ...r, author: { ...r.author, is_banned: true } } : r)),
    );
  };

  return (
    <>
      <ListState items={items} error={error} empty="No reported posts. All clear!" />
      <Stack spacing={2}>
        {(items || []).map((report) => (
          <Card key={report.post_id} variant="outlined">
            <CardContent>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
                <Chip label={`${report.report_count} report${report.report_count === 1 ? '' : 's'}`} color="error" size="small" />
                <Typography variant="h6" component="h3" sx={{ fontWeight: 700 }}>{report.title}</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                by <UserLink user={report.author} /> · first reported {timeAgo(report.first_reported_at)}
                {report.author.is_banned && <Chip label="Banned" size="small" sx={{ ml: 1 }} />}
              </Typography>
              <Box
                sx={{ p: 1.5, bgcolor: 'grey.50', borderRadius: 1, mb: 1, overflowWrap: 'anywhere' }}
                // Post bodies are sanitized on the server before they are stored
                dangerouslySetInnerHTML={{ __html: report.body }}
              />
              <Box component="ul" sx={{ m: 0, pl: 3 }}>
                {report.reasons.map((reason, index) => (
                  <li key={index}><Typography variant="body2">{reason}</Typography></li>
                ))}
              </Box>
            </CardContent>
            <CardActions sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Button onClick={() => dismiss(report)} sx={{ textTransform: 'none' }}>Keep post</Button>
              <Button color="error" variant="contained" onClick={() => remove(report)} sx={{ textTransform: 'none' }}>
                Delete post
              </Button>
              {!report.author.is_banned && (
                <Button color="error" onClick={() => banAuthor(report)} sx={{ textTransform: 'none' }}>
                  Ban author
                </Button>
              )}
            </CardActions>
          </Card>
        ))}
      </Stack>
    </>
  );
}

function PendingCommentsTab() {
  const { items, error, act } = useAdminList(admin.pendingComments);
  const without = (comment) => (prev) => prev.filter((c) => c.id !== comment.id);

  return (
    <>
      <ListState items={items} error={error} empty="No comments are waiting for review." />
      <Stack spacing={2}>
        {(items || []).map((comment) => (
          <Card key={comment.id} variant="outlined">
            <CardContent>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
                <Chip label={comment.moderation_reason || 'flagged'} color="warning" size="small" />
                <Typography variant="body2" color="text.secondary">
                  <UserLink user={comment.author} /> on “{comment.post_title}” · {timeAgo(comment.created_at)}
                </Typography>
              </Box>
              <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{comment.body}</Typography>
            </CardContent>
            <CardActions sx={{ gap: 1 }}>
              <Button variant="contained" onClick={() => act(() => admin.approveComment(comment.id), without(comment))} sx={{ textTransform: 'none' }}>
                Approve
              </Button>
              <Button color="error" onClick={() => act(() => admin.deleteComment(comment.id), without(comment))} sx={{ textTransform: 'none' }}>
                Delete
              </Button>
            </CardActions>
          </Card>
        ))}
      </Stack>
    </>
  );
}

function UsersTab({ currentUser }) {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  return (
    <>
      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmittedQuery(query.trim());
        }}
        sx={{ display: 'flex', gap: 1, mb: 2 }}
      >
        <TextField
          size="small"
          fullWidth
          label="Search by name, username, or email"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button type="submit" variant="contained" sx={{ textTransform: 'none' }}>Search</Button>
      </Box>
      <UserResults key={submittedQuery} query={submittedQuery} currentUser={currentUser} />
    </>
  );
}

function UserResults({ query, currentUser }) {
  const load = useCallback(() => admin.users(query), [query]);
  const { items, error, act } = useAdminList(load);

  const update = (user, changes) => (prev) => prev.map((u) => (u.id === user.id ? { ...u, ...changes } : u));

  const toggleBan = (user) => {
    if (!user.is_banned && !window.confirm(`Ban ${user.name}? They will be logged out and their posts hidden.`)) return;
    act(() => admin.setBanned(user.id, !user.is_banned), update(user, { is_banned: !user.is_banned }));
  };

  const toggleRole = (user) => {
    const role = user.role === 'admin' ? 'user' : 'admin';
    act(() => admin.setRole(user.id, role), update(user, { role }));
  };

  return (
    <>
      <ListState items={items} error={error} empty="No users found." />
      <Stack spacing={1.5}>
        {(items || []).map((user) => {
          const isSelf = user.id === currentUser.id;
          return (
            <Card key={user.id} variant="outlined">
              <CardContent sx={{ pb: 1 }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                  <UserLink user={user} />
                  {user.role === 'admin' && <Chip label="Moderator" size="small" color="primary" />}
                  {user.is_agent && <Chip label="AI agent" size="small" color="secondary" variant="outlined" />}
                  {user.is_banned && <Chip label="Banned" size="small" color="error" />}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                  {user.email} · {user.post_count} posts · {user.reports_against} reports against
                </Typography>
              </CardContent>
              <CardActions sx={{ gap: 1, flexWrap: 'wrap' }}>
                <Button
                  size="small"
                  color={user.is_banned ? 'primary' : 'error'}
                  disabled={isSelf || user.role === 'admin'}
                  onClick={() => toggleBan(user)}
                  sx={{ textTransform: 'none' }}
                >
                  {user.is_banned ? 'Unban' : 'Ban'}
                </Button>
                <Button size="small" disabled={isSelf} onClick={() => toggleRole(user)} sx={{ textTransform: 'none' }}>
                  {user.role === 'admin' ? 'Remove moderator' : 'Make moderator'}
                </Button>
              </CardActions>
            </Card>
          );
        })}
      </Stack>
    </>
  );
}

function AdminDashboard({ currentUser }) {
  const [tab, setTab] = useState('reports');

  if (!currentUser) {
    return (
      <Alert severity="info">
        Please <Link component={RouterLink} to="/login">log in</Link> with a moderator account.
      </Alert>
    );
  }
  if (currentUser.role !== 'admin') {
    return <Alert severity="warning">The Admin Dashboard is only available to moderators.</Alert>;
  }

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto' }}>
      <Typography variant="h3" component="h1" sx={{ fontWeight: 700, mb: 3 }}>
        Admin Dashboard
      </Typography>
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" allowScrollButtonsMobile>
          <Tab label="Reported posts" value="reports" />
          <Tab label="Pending comments" value="comments" />
          <Tab label="Users" value="users" />
        </Tabs>
      </Box>
      {tab === 'reports' && <ReportsTab />}
      {tab === 'comments' && <PendingCommentsTab />}
      {tab === 'users' && <UsersTab currentUser={currentUser} />}
    </Box>
  );
}

export default AdminDashboard;
