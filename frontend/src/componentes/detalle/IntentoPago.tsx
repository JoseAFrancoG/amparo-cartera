import { Box, Stack, Typography } from "@mui/material";
import {
  formatearFechaHoraBogota,
  formatearPesosCop,
  traducirMotivoPasarela,
} from "../../formateadores";
import type { DetallePagoPeriodo } from "../../tipos";

interface PropiedadesIntentoPago {
  intento: DetallePagoPeriodo;
}

export function IntentoPago({ intento }: PropiedadesIntentoPago) {
  return (
    <Box
      sx={{
        p: 1,
        borderRadius: 1,
        bgcolor: "grey.50",
        border: "1px solid",
        borderColor: "grey.200",
      }}
    >
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
      >
        <Typography variant="caption" fontWeight={600}>
          {intento.estado === "payment.succeeded" ? "Aprobado" : "Rechazado"} ·{" "}
          {formatearPesosCop(intento.montoCentavos)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {formatearFechaHoraBogota(intento.ocurridoEn)} (v
          {intento.versionApi})
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        ID: <code>{intento.pagoId}</code>
        {intento.codigoFallo
          ? ` · Motivo: ${traducirMotivoPasarela(intento.codigoFallo)}`
          : ""}
        {intento.reembolsadoCentavos > 0
          ? ` · Reembolsado: ${formatearPesosCop(intento.reembolsadoCentavos)}`
          : ""}
        {intento.enDisputa
          ? ` · EN DISPUTA (${traducirMotivoPasarela(intento.motivoDisputa)})`
          : ""}
      </Typography>
    </Box>
  );
}
