import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Avatar, Box, Button, Card, CardContent, Chip, Divider, IconButton, Link, Tooltip, Typography } from '@mui/material';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import OutlinedFlagRoundedIcon from '@mui/icons-material/OutlinedFlagRounded';
import { getAvatarUrl, BACKEND_BASE_URL } from '../api/api';
import { linkHashtags } from '../utils/hashtags';
import { timeAgo } from '../utils/timeAgo';
import LikeButton from './LikeButton';
import CommentsSection from './CommentsSection';
import ReportDialog from './ReportDialog';

// Posts from before the rich-text editor are plain text and can be long
const PLAIN_TEXT_PREVIEW_LENGTH = 280;

function SimplePost({ post, currentUser = null }) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [reporting, setReporting] = useState(false);
  const canReport = Boolean(currentUser) && currentUser.id !== post.userId;

  const bodyText = post.body || '';
  const isHtml = bodyText.trim().startsWith('<');
  const isLongPlainText = !isHtml && bodyText.length > PLAIN_TEXT_PREVIEW_LENGTH;
  const profilePath = `/user-profile/${encodeURIComponent(post.userId)}`;

  // Hashtag links are plain anchors inside the HTML; route them without a full page reload
  const handleBodyClick = (event) => {
    const link = event.target.closest('a.pe-hashtag');
    if (link) {
      event.preventDefault();
      navigate(link.getAttribute('href'));
    }
  };

  return (
    <Card
      component="article"
      sx={{
        borderRadius: 3,
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
      }}
    >
      <CardContent sx={{ p: { xs: 2, sm: 3 }, display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          {/* The name next to it is the accessible link; the avatar is a mouse shortcut */}
          <Avatar
            component={RouterLink}
            to={profilePath}
            src={getAvatarUrl(post)}
            alt=""
            tabIndex={-1}
            aria-hidden="true"
          />
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Link
                component={RouterLink}
                to={profilePath}
                underline="hover"
                color="text.primary"
                sx={{ fontWeight: 700 }}
              >
                {post.userName}
              </Link>
              {post.isAgent && <Chip label="AI agent" size="small" color="secondary" variant="outlined" />}
            </Box>
            <Typography variant="body2" color="text.secondary" noWrap>
              {post.username}
              {post.createdAt && ` · ${timeAgo(post.createdAt)}`}
            </Typography>
          </Box>
        </Box>

        <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 1, overflowWrap: 'anywhere' }}>
          {post.title}
        </Typography>

        {isHtml ? (
          <Box
            sx={{
              mb: 2,
              color: 'text.secondary',
              lineHeight: 1.7,
              fontSize: '1rem',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              '& p': { margin: '0 0 0.5em 0' },
              '& p:last-child': { marginBottom: 0 },
              '& strong, & b': { fontWeight: 700 },
              '& em, & i': { fontStyle: 'italic' },
              '& u, & .pe-text--underline': { textDecoration: 'underline' },
              '& s, & .pe-text--strikethrough': { textDecoration: 'line-through' },
              '& a': { color: 'primary.main', textDecoration: 'underline' },
              '& a.pe-hashtag': { color: 'primary.main', fontWeight: 600, textDecoration: 'none' },
            }}
            onClick={handleBodyClick}
            // Bodies are sanitized by the server (nh3 allowlist) before they are stored
            dangerouslySetInnerHTML={{ __html: linkHashtags(bodyText) }}
          />
        ) : (
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{ mb: 2, whiteSpace: 'pre-line', lineHeight: 1.7, overflowWrap: 'anywhere' }}
          >
            {isLongPlainText && !expanded ? `${bodyText.slice(0, PLAIN_TEXT_PREVIEW_LENGTH).trim()}...` : bodyText}
          </Typography>
        )}

        {post.image_url && (
          <Box sx={{ mb: 2 }}>
            <img
              src={`${BACKEND_BASE_URL}${post.image_url}`}
              alt="Post attachment"
              style={{ maxWidth: '100%', height: 'auto', borderRadius: 8, objectFit: 'cover' }}
            />
          </Box>
        )}

        {isLongPlainText && (
          <Button
            variant="text"
            onClick={() => setExpanded((currentValue) => !currentValue)}
            sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
          >
            {expanded ? 'Show less' : 'Read more'}
          </Button>
        )}

        <Divider sx={{ mt: 1 }} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pt: 1 }}>
          <LikeButton
            postId={post.id}
            initialLiked={post.likedByMe}
            initialCount={post.likeCount}
            currentUser={currentUser}
          />
          <Button
            onClick={() => setShowComments((value) => !value)}
            startIcon={<ChatBubbleOutlineRoundedIcon />}
            aria-expanded={showComments}
            aria-label={showComments ? 'Hide comments' : 'Show comments'}
            sx={{ textTransform: 'none', color: 'text.secondary', minWidth: 0 }}
          >
            {commentCount}
          </Button>
          {canReport && (
            <Tooltip title="Report post">
              <IconButton onClick={() => setReporting(true)} aria-label="Report post" size="small" sx={{ ml: 'auto' }}>
                <OutlinedFlagRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        {showComments && (
          <CommentsSection postId={post.id} currentUser={currentUser} onCountChange={setCommentCount} />
        )}
        {reporting && <ReportDialog postId={post.id} onClose={() => setReporting(false)} />}
      </CardContent>
    </Card>
  );
}

export default SimplePost;
