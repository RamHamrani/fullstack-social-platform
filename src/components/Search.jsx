import { TextField } from '@mui/material';

function Search({ value, onChange }) {
  return (
    <TextField
      fullWidth
      label="Search users by username or name"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      sx={{ mb: 3, bgcolor: 'background.paper' }}
    />
  );
}

export default Search;
