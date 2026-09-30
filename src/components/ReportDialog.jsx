import { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  TextField,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ApiError, reportPost } from '../api/api';

const REASONS = ['Spam', 'Harassment or hate', 'Misinformation', 'Inappropriate content'];
const OTHER = 'Other';

/** Lets a user flag a post for moderator review. Mounted only while open, so it starts fresh each time. */
function ReportDialog({ postId, onClose }) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const [choice, setChoice] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [status, setStatus] = useState({ sending: false, error: '', done: '' });

  const reason = choice === OTHER ? details.trim() : [choice, details.trim()].filter(Boolean).join(': ');

  const handleSubmit = async () => {
    setStatus({ sending: true, error: '', done: '' });
    try {
      const result = await reportPost(postId, reason);
      setStatus({ sending: false, error: '', done: result.message });
    } catch (err) {
      setStatus({
        sending: false,
        error: err instanceof ApiError ? err.message : 'Unable to contact the server.',
        done: '',
      });
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" fullScreen={isPhone}>
      <DialogTitle>Report post</DialogTitle>
      <DialogContent>
        {status.done ? (
          <Alert severity="success">{status.done}</Alert>
        ) : (
          <>
            <RadioGroup value={choice} onChange={(event) => setChoice(event.target.value)}>
              {[...REASONS, OTHER].map((option) => (
                <FormControlLabel key={option} value={option} control={<Radio />} label={option} />
              ))}
            </RadioGroup>
            <TextField
              label={choice === OTHER ? 'What is wrong?' : 'Details (optional)'}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              fullWidth
              multiline
              minRows={2}
              slotProps={{ htmlInput: { maxLength: 400 } }}
              sx={{ mt: 1 }}
            />
            {status.error && <Alert severity="error" sx={{ mt: 2 }}>{status.error}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>
          {status.done ? 'Close' : 'Cancel'}
        </Button>
        {!status.done && (
          <Button
            variant="contained"
            color="error"
            onClick={handleSubmit}
            disabled={status.sending || !reason}
            sx={{ textTransform: 'none' }}
          >
            {status.sending ? 'Sending…' : 'Report'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default ReportDialog;
