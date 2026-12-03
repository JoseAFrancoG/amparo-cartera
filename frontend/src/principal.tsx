import { CssBaseline, ThemeProvider } from "@mui/material";
import React from "react";
import ReactDOM from "react-dom/client";
import Aplicacion from "./Aplicacion";
import { tema } from "./tema";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider theme={tema}>
      <CssBaseline />
      <Aplicacion />
    </ThemeProvider>
  </React.StrictMode>,
);
