import { createTheme } from '@mui/material/styles';
import { typography } from './typography';
import { palette } from './pallete';

export const appTheme = createTheme({
  palette,
  typography,
  shape: {
    borderRadius: 8,
  },
});
