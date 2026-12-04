import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import RefreshIcon from "@mui/icons-material/Refresh";
import {
  AppBar,
  Box,
  Button,
  CircularProgress,
  Stack,
  TextField,
  Toolbar,
  Typography,
} from "@mui/material";
import { FECHA_CORTE_DEFECTO } from "../constantes";

interface PropiedadesEncabezado {
  fechaCorte: string;
  cargando: boolean;
  alCambiarFecha: (fecha: string) => void;
  alActualizar: () => void;
}

export function Encabezado({
  fechaCorte,
  cargando,
  alCambiarFecha,
  alActualizar,
}: PropiedadesEncabezado) {
  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{ borderBottom: "1px solid rgba(255,255,255,0.12)" }}
    >
      <Toolbar sx={{ gap: 2, flexWrap: "wrap", py: 1 }}>
        <AccountBalanceWalletIcon />
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h6" lineHeight={1.2}>
            Amparo · Control de Cartera
          </Typography>
          <Typography variant="caption" sx={{ opacity: 0.85 }}>
            Estado de suscripciones PagoNorte (Zona horaria: Bogotá)
          </Typography>
        </Box>

        <Stack
          direction="row"
          spacing={1.5}
          alignItems="center"
          flexWrap="wrap"
        >
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{
              bgcolor: "rgba(255, 255, 255, 0.12)",
              px: 1.5,
              py: 0.5,
              borderRadius: 1.5,
            }}
          >
            <Typography
              variant="body2"
              fontWeight={500}
              sx={{ color: "common.white", whiteSpace: "nowrap" }}
            >
              Fecha de corte
            </Typography>
            <TextField
              size="small"
              type="date"
              hiddenLabel
              inputProps={{ "aria-label": "Fecha de corte" }}
              value={fechaCorte}
              onChange={(evento) => {
                if (evento.target.value) alCambiarFecha(evento.target.value);
              }}
              sx={{
                bgcolor: "background.paper",
                borderRadius: 1,
                "& .MuiInputBase-input": { py: 0.75, fontSize: "0.875rem" },
              }}
            />
          </Stack>
          {fechaCorte !== FECHA_CORTE_DEFECTO && (
            <Button
              variant="outlined"
              color="inherit"
              size="small"
              onClick={() => alCambiarFecha(FECHA_CORTE_DEFECTO)}
            >
              Corte 18 nov
            </Button>
          )}
          <Button
            variant="contained"
            color="secondary"
            size="small"
            startIcon={
              cargando ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon />
            }
            disabled={cargando}
            onClick={alActualizar}
          >
            Actualizar
          </Button>
        </Stack>
      </Toolbar>
    </AppBar>
  );
}
