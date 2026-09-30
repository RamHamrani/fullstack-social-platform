import { useState } from 'react';
import { Button, Tooltip } from '@mui/material';
import FavoriteRoundedIcon from '@mui/icons-material/FavoriteRounded';
import FavoriteBorderRoundedIcon from '@mui/icons-material/FavoriteBorderRounded';
import { setPostLike } from '../api/api';

/** Heart toggle that updates instantly and rolls back if the server rejects the change. */
function LikeButton({ postId, initialLiked = false, initialCount = 0, currentUser }) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);

  const handleClick = async () => {
    const nextLiked = !liked;
    const previous = { liked, count };
    setLiked(nextLiked);
    setCount((value) => value + (nextLiked ? 1 : -1));
    setPending(true);

    try {
      const result = await setPostLike(postId, nextLiked);
      setLiked(result.liked);
      setCount(result.like_count);
    } catch {
      setLiked(previous.liked);
      setCount(previous.count);
    } finally {
      setPending(false);
    }
  };

  const button = (
    <Button
      onClick={handleClick}
      disabled={!currentUser || pending}
      color={liked ? 'error' : 'inherit'}
      startIcon={liked ? <FavoriteRoundedIcon /> : <FavoriteBorderRoundedIcon />}
      aria-pressed={liked}
      aria-label={liked ? 'Unlike' : 'Like'}
      sx={{ textTransform: 'none', minWidth: 0, color: liked ? undefined : 'text.secondary' }}
    >
      {count}
    </Button>
  );

  if (currentUser) return button;
  return (
    <Tooltip title="Log in to like posts">
      <span>{button}</span>
    </Tooltip>
  );
}

export default LikeButton;
