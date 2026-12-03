import { createTheme } from "@mui/material/styles";

export const tema = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#1b3a57",
    },
    secondary: {
      main: "#00796b",
    },
    background: {
      default: "#f4f6f9",
      paper: "#ffffff",
    },
  },
  shape: {
    borderRadius: 10,
  },
  typography: {
    fontFamily: "'Roboto', sans-serif",
    h5: {
      fontWeight: 700,
    },
    h6: {
      fontWeight: 600,
    },
  },
  components: {
    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          border: "1px solid #e2e8f0",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        outlined: {
          borderColor: "#e2e8f0",
        },
      },
    },
  },
});
