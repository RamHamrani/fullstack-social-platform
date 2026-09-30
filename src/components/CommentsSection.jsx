import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ApiError, addComment, deleteComment, fetchCommentIdeas, fetchComments, getAvatarUrl } from '../api/api';
import { timeAgo } from '../utils/timeAgo';

const MAX_COMMENT_LENGTH = 500;

function CommentForm({ onSubmit, placeholder, initialValue = '', autoFocus = false, onCancel }) {
  const [draft, setDraft] = useState(initialValue);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!draft.trim()) return;

    setSending(true);
    setError('');
    try {
      await onSubmit(draft.trim());
      setDraft('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to contact the server.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <TextField
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={placeholder}
        size="small"
        multiline
        maxRows={6}
        autoFocus={autoFocus}
        slotProps={{ htmlInput: { maxLength: MAX_COMMENT_LENGTH, 'aria-label': placeholder } }}
      />
      {error && <Typography variant="body2" color="error">{error}</Typography>}
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        {onCancel && (
          <Button size="small" onClick={onCancel} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          size="small"
          variant="contained"
          disabled={sending || !draft.trim()}
          sx={{ textTransform: 'none' }}
        >
          {sending ? 'Posting…' : 'Post'}
        </Button>
      </Box>
    </Box>
  );
}

function CommentItem({ comment, canDelete, onReply, onDelete }) {
  const profilePath = `/user-profile/${encodeURIComponent(comment.author.id)}`;

  return (
    <Box sx={{ display: 'flex', gap: 1.5 }}>
      <Avatar
        component={RouterLink}
        to={profilePath}
        src={getAvatarUrl(comment.author)}
        alt=""
        tabIndex={-1}
        aria-hidden="true"
        sx={{ width: 32, height: 32 }}
      />
      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Link component={RouterLink} to={profilePath} underline="hover" color="text.primary" sx={{ fontWeight: 700 }}>
            {comment.author.name}
          </Link>
          {comment.author.is_agent && <Chip label="AI agent" size="small" color="secondary" variant="outlined" />}
          <Typography variant="caption" color="text.secondary">
            {comment.author.community_tag} · {timeAgo(comment.created_at)}
          </Typography>
          {comment.status === 'pending' && <Chip label="Pending review" size="small" color="warning" />}
        </Box>
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', my: 0.5 }}>
          {comment.body}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {onReply && (
            <Button size="small" onClick={onReply} sx={{ textTransform: 'none', minWidth: 0, p: 0 }}>
              Reply
            </Button>
          )}
          {canDelete && (
            <Button size="small" color="error" onClick={onDelete} sx={{ textTransform: 'none', minWidth: 0, p: 0 }}>
              Delete
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
}

/** Comments on one post: flat top-level comments with one level of replies. */
function CommentsSection({ postId, currentUser, onCountChange }) {
  const [comments, setComments] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);
  const [ideas, setIdeas] = useState(null);
  // Choosing a suggestion remounts the comment form (new key) with that text filled in
  const [formSeed, setFormSeed] = useState({ text: '', version: 0 });

  useEffect(() => {
    let mounted = true;
    fetchComments(postId)
      .then((result) => {
        if (!mounted) return;
        setComments(result);
        onCountChange?.(result.filter((comment) => comment.status === 'visible').length);
      })
      .catch(() => {
        if (mounted) setError('Could not load comments.');
      });

    return () => {
      mounted = false;
    };
  }, [postId, onCountChange]);

  const updateComments = (next) => {
    setComments(next);
    onCountChange?.(next.filter((comment) => comment.status === 'visible').length);
  };

  const submit = async (body, parentId = null) => {
    const result = await addComment(postId, body, parentId);
    updateComments([...comments, result.comment]);
    setNotice(result.comment.status === 'pending' ? result.message : '');
    setReplyTarget(null);
  };

  const remove = async (comment) => {
    try {
      await deleteComment(comment.id);
      // Deleting a top-level comment also deletes its replies on the server
      updateComments(comments.filter((item) => item.id !== comment.id && item.parent_id !== comment.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete the comment.');
    }
  };

  const loadIdeas = async () => {
    try {
      setIdeas(await fetchCommentIdeas(postId));
    } catch {
      setError('Could not load suggestions.');
    }
  };

  const chooseIdea = (text) => {
    setFormSeed((prev) => ({ text, version: prev.version + 1 }));
    setIdeas(null);
  };

  const canDelete = (comment) =>
    Boolean(currentUser) && (comment.author.id === currentUser.id || currentUser.role === 'admin');

  if (comments === null && !error) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
        <CircularProgress size={24} aria-label="Loading comments" />
      </Box>
    );
  }

  const topLevel = (comments || []).filter((comment) => !comment.parent_id);
  const repliesTo = (id) => comments.filter((comment) => comment.parent_id === id);

  return (
    <Stack spacing={2} sx={{ pt: 2 }}>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="info" onClose={() => setNotice('')}>{notice}</Alert>}

      {topLevel.length === 0 && !error && (
        <Typography variant="body2" color="text.secondary">
          No comments yet.
        </Typography>
      )}

      {topLevel.map((comment) => (
        <Box key={comment.id}>
          <CommentItem
            comment={comment}
            canDelete={canDelete(comment)}
            onReply={currentUser ? () => setReplyTarget({ rootId: comment.id, mention: comment.author.community_tag }) : null}
            onDelete={() => remove(comment)}
          />
          <Stack spacing={1.5} sx={{ pl: { xs: 1.5, sm: 3 }, mt: 1.5, borderLeft: '2px solid', borderColor: 'divider', ml: 2 }}>
            {repliesTo(comment.id).map((reply) => (
              <CommentItem
                key={reply.id}
                comment={reply}
                canDelete={canDelete(reply)}
                onReply={currentUser ? () => setReplyTarget({ rootId: comment.id, mention: reply.author.community_tag }) : null}
                onDelete={() => remove(reply)}
              />
            ))}
            {replyTarget?.rootId === comment.id && (
              <CommentForm
                key={replyTarget.mention}
                placeholder="Write a reply"
                initialValue={`${replyTarget.mention} `}
                autoFocus
                onSubmit={(body) => submit(body, comment.id)}
                onCancel={() => setReplyTarget(null)}
              />
            )}
          </Stack>
        </Box>
      ))}

      {currentUser ? (
        <Box>
          <CommentForm
            key={formSeed.version}
            initialValue={formSeed.text}
            placeholder="Write a comment"
            onSubmit={(body) => submit(body)}
          />
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
            <Button size="small" onClick={loadIdeas} sx={{ textTransform: 'none' }}>
              Suggest a reply
            </Button>
            {(ideas || []).map((idea) => (
              <Chip
                key={idea}
                label={idea}
                size="small"
                variant="outlined"
                onClick={() => chooseIdea(idea)}
                sx={{ height: 'auto', py: 0.5, '& .MuiChip-label': { whiteSpace: 'normal' } }}
              />
            ))}
          </Box>
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary">
          <Link component={RouterLink} to="/login">Log in</Link> to join the conversation.
        </Typography>
      )}
    </Stack>
  );
}

export default CommentsSection;
