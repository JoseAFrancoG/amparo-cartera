import CloseIcon from "@mui/icons-material/Close";
import {
  Alert,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import {
  METADATOS_ESTADO,
  formatearFechaHoraBogota,
  formatearPesosCop,
} from "../formateadores";
import type { ItemCarteraCliente } from "../tipos";
import { DetallePeriodo } from "./detalle/DetallePeriodo";

interface PropiedadesDetalleCliente {
  cliente: ItemCarteraCliente | null;
  alCerrar: () => void;
}

export function DetalleClienteDrawer({
  cliente,
  alCerrar,
}: PropiedadesDetalleCliente) {
  if (!cliente) return null;

  const metadatosEstado = METADATOS_ESTADO[cliente.estado];

  return (
    <Drawer
      anchor="right"
      open={Boolean(cliente)}
      onClose={alCerrar}
      PaperProps={{ sx: { width: { xs: "100%", sm: 540 }, p: 3 } }}
    >
      <Stack
        direction="row"
        alignItems="flex-start"
        justifyContent="space-between"
        spacing={2}
      >
        <Box>
          <Typography variant="h6">{cliente.nombre}</Typography>
          <Typography variant="body2" color="text.secondary">
            Doc. {cliente.documento} · Suscripción{" "}
            <code>{cliente.suscripcionId}</code>
          </Typography>
        </Box>
        <IconButton onClick={alCerrar} aria-label="Cerrar detalle">
          <CloseIcon />
        </IconButton>
      </Stack>

      <Stack
        direction="row"
        spacing={1}
        sx={{ mt: 2, flexWrap: "wrap", gap: 1 }}
      >
        <Chip
          label={metadatosEstado.etiqueta}
          color={metadatosEstado.color}
          size="small"
        />
        <Chip
          label={`Plan ${cliente.plan} · ${formatearPesosCop(cliente.valorPlanCentavos)}`}
          variant="outlined"
          size="small"
        />
        <Chip
          label={`Día cobro: ${cliente.diaCobro}`}
          variant="outlined"
          size="small"
        />
        <Chip
          label={`Inicio: ${cliente.fechaInicio}`}
          variant="outlined"
          size="small"
        />
      </Stack>

      {cliente.estado === "EN_MORA" && (
        <Alert severity="error" sx={{ mt: 2 }}>
          <Typography variant="subtitle2" fontWeight={700}>
            En mora · Saldo pendiente estimado:{" "}
            {formatearPesosCop(cliente.montoAdeudadoCentavos)}
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.2, mt: 0.5 }}>
            {cliente.motivosMora.map((motivo) => (
              <li key={motivo}>
                <Typography variant="body2">{motivo}</Typography>
              </li>
            ))}
          </Box>
        </Alert>
      )}

      {cliente.estado === "CANCELADO" && cliente.canceladoEn && (
        <Alert severity="info" sx={{ mt: 2 }}>
          Suscripción cancelada con vigencia desde{" "}
          <strong>{formatearFechaHoraBogota(cliente.canceladoEn)}</strong>{" "}
          (hora Bogotá).
        </Alert>
      )}

      <Divider sx={{ my: 2.5 }} />

      <Typography variant="subtitle1" fontWeight={600} gutterBottom>
        Detalle por periodo exigible
      </Typography>

      <Stack spacing={1.5}>
        {cliente.periodos.map((periodo) => (
          <DetallePeriodo key={periodo.periodo} periodo={periodo} />
        ))}
      </Stack>
    </Drawer>
  );
}
