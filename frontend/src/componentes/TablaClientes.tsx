import {
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Stack,
} from "@mui/material";
import { METADATOS_ESTADO, formatearPesosCop } from "../formateadores";
import type { ItemCarteraCliente } from "../tipos";

interface PropiedadesTablaClientes {
  clientes: ItemCarteraCliente[];
  alVerDetalle: (cliente: ItemCarteraCliente) => void;
}

export function TablaClientes({
  clientes,
  alVerDetalle,
}: PropiedadesTablaClientes) {
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Cliente</TableCell>
            <TableCell>Plan</TableCell>
            <TableCell align="center">Día cobro</TableCell>
            <TableCell>Estado</TableCell>
            <TableCell>Detalle / Por qué</TableCell>
            <TableCell align="right">Saldo mora</TableCell>
            <TableCell align="right">Acción</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {clientes.map((cliente) => {
            const metadatos = METADATOS_ESTADO[cliente.estado];
            return (
              <TableRow
                key={cliente.suscripcionId}
                hover
                sx={{
                  bgcolor:
                    cliente.estado === "EN_MORA"
                      ? "rgba(211, 47, 47, 0.03)"
                      : undefined,
                }}
              >
                <TableCell>
                  <Typography variant="body2" fontWeight={600}>
                    {cliente.nombre}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    CC {cliente.documento} · {cliente.suscripcionId}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{cliente.plan}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {formatearPesosCop(cliente.valorPlanCentavos)}/mes
                  </Typography>
                </TableCell>
                <TableCell align="center">{cliente.diaCobro}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={metadatos.etiqueta}
                    color={metadatos.color}
                  />
                </TableCell>
                <TableCell sx={{ maxWidth: 380 }}>
                  {cliente.estado === "EN_MORA" ? (
                    <Stack spacing={0.25}>
                      <Typography
                        variant="caption"
                        fontWeight={700}
                        color="error.main"
                      >
                        Debe: {cliente.periodosAdeudados.join(", ")}
                      </Typography>
                      {cliente.motivosMora.map((motivo) => (
                        <Typography
                          key={motivo}
                          variant="caption"
                          color="text.secondary"
                        >
                          • {motivo}
                        </Typography>
                      ))}
                    </Stack>
                  ) : cliente.estado === "CANCELADO" ? (
                    <Typography variant="caption" color="text.secondary">
                      Cancelada antes del corte. Sin periodos exigibles sin
                      cubrir.
                    </Typography>
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      {cliente.periodos.length} periodo(s) exigible(s)
                      cubierto(s).
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right">
                  <Typography
                    variant="body2"
                    fontWeight={cliente.montoAdeudadoCentavos > 0 ? 700 : 400}
                    color={
                      cliente.montoAdeudadoCentavos > 0
                        ? "error.main"
                        : "text.secondary"
                    }
                  >
                    {formatearPesosCop(cliente.montoAdeudadoCentavos)}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => alVerDetalle(cliente)}
                  >
                    Ver detalle
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
