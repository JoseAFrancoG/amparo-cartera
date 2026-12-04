import { Box, Stack, Typography } from "@mui/material";
import type { CasoRevision } from "../tipos";
import { TarjetaCasoRevision } from "./TarjetaCasoRevision";

interface PropiedadesPanelCasosRevision {
  casos: CasoRevision[];
}

export function PanelCasosRevision({
  casos,
}: PropiedadesPanelCasosRevision) {
  return (
    <Box sx={{ p: 2.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Situaciones atípicas detectadas en los eventos que requieren gestión o
        validación del equipo de cartera.
      </Typography>
      <Stack spacing={1.5}>
        {casos.map((caso) => (
          <TarjetaCasoRevision key={caso.id} caso={caso} />
        ))}
      </Stack>
    </Box>
  );
}
