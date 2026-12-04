import {
  Chip,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { METADATOS_SEVERIDAD, formatearPesosCop } from "../formateadores";
import type { CasoRevision } from "../tipos";

interface PropiedadesTarjetaCasoRevision {
  caso: CasoRevision;
}

export function TarjetaCasoRevision({
  caso,
}: PropiedadesTarjetaCasoRevision) {
  const severidad = METADATOS_SEVERIDAD[caso.severidad];

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        spacing={1}
      >
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          flexWrap="wrap"
          gap={0.5}
        >
          <Chip
            size="small"
            label={severidad.etiqueta}
            color={severidad.color}
          />
          <Chip size="small" variant="outlined" label={caso.categoria} />
          {caso.periodo && (
            <Chip
              size="small"
              variant="outlined"
              label={`Periodo ${caso.periodo}`}
            />
          )}
        </Stack>
        {caso.montoCentavos !== null && (
          <Typography
            variant="subtitle2"
            fontWeight={700}
            color="primary.main"
          >
            Monto involucrado: {formatearPesosCop(caso.montoCentavos)}
          </Typography>
        )}
      </Stack>

      <Typography variant="subtitle1" fontWeight={600} sx={{ mt: 1 }}>
        {caso.titulo}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {caso.descripcion}
      </Typography>
      <Typography variant="body2" sx={{ mt: 1, color: "secondary.main" }}>
        <strong>Acción sugerida:</strong> {caso.accionSugerida}
      </Typography>
    </Paper>
  );
}
