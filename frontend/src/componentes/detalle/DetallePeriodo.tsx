import { Box, Chip, Paper, Stack, Typography } from "@mui/material";
import { formatearPesosCop } from "../../formateadores";
import type { DetalleEstadoPeriodo } from "../../tipos";
import { IntentoPago } from "./IntentoPago";

interface PropiedadesDetallePeriodo {
  periodo: DetalleEstadoPeriodo;
}

export function DetallePeriodo({ periodo }: PropiedadesDetallePeriodo) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderLeft: 4,
        borderLeftColor: periodo.cubierto ? "success.main" : "error.main",
      }}
    >
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
      >
        <Box>
          <Typography variant="subtitle2" fontWeight={700}>
            Periodo {periodo.periodo}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Exigible desde {periodo.fechaExigible}
          </Typography>
        </Box>
        <Chip
          size="small"
          label={periodo.cubierto ? "Cubierto" : "Sin cubrir"}
          color={periodo.cubierto ? "success" : "error"}
          variant={periodo.cubierto ? "outlined" : "filled"}
        />
      </Stack>

      <Typography variant="body2" sx={{ mt: 1 }}>
        {periodo.motivo}
      </Typography>

      <Typography variant="caption" color="text.secondary" display="block">
        Esperado: {formatearPesosCop(periodo.esperadoCentavos)} · Cobrado:{" "}
        {formatearPesosCop(periodo.aprobadoCentavos)} · Devuelto:{" "}
        {formatearPesosCop(periodo.reembolsadoCentavos)} · Neto:{" "}
        {formatearPesosCop(periodo.netoCentavos)}
      </Typography>

      {periodo.intentos.length > 0 && (
        <Box sx={{ mt: 1.5 }}>
          <Typography
            variant="caption"
            fontWeight={600}
            color="text.secondary"
          >
            Intentos y movimientos:
          </Typography>
          <Stack spacing={0.75} sx={{ mt: 0.5 }}>
            {periodo.intentos.map((intento) => (
              <IntentoPago key={intento.pagoId} intento={intento} />
            ))}
          </Stack>
        </Box>
      )}
    </Paper>
  );
}
