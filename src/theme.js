import { createTheme, responsiveFontSizes } from '@mui/material/styles';

// responsiveFontSizes scales headings down on small screens (h3 page titles are too big on phones)
const theme = responsiveFontSizes(createTheme());

export default theme;
