import {
  Box,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useMemo } from "react";
import { formatearPesosCop } from "../formateadores";
import { calcularTotalesRecaudo } from "../selectores/cartera";
import type { ResumenRecaudoPeriodo } from "../tipos";

interface PropiedadesPanelRecaudo {
  fechaCorte: string;
  filas: ResumenRecaudoPeriodo[];
}

export function PanelRecaudo({ fechaCorte, filas }: PropiedadesPanelRecaudo) {
  const totalesRecaudo = useMemo(() => calcularTotalesRecaudo(filas), [filas]);

  return (
    <Box sx={{ p: 2.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Resumen mensual de pagos aprobados menos devoluciones hasta la fecha de
        corte ({fechaCorte}). Las etiquetas indican movimientos sin cliente
        asociado en <code>clientes.csv</code>.
      </Typography>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Periodo</TableCell>
              <TableCell align="right">Pagos aprobados</TableCell>
              <TableCell align="right">Cobrado bruto</TableCell>
              <TableCell align="right">Devuelto</TableCell>
              <TableCell align="right">Recaudo neto</TableCell>
              <TableCell>Notas</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filas.map((fila) => (
              <TableRow key={fila.periodo} hover>
                <TableCell>
                  <Typography fontWeight={600}>{fila.periodo}</Typography>
                </TableCell>
                <TableCell align="right">
                  {fila.cantidadPagosAprobados}
                </TableCell>
                <TableCell align="right">
                  {formatearPesosCop(fila.cobradoBrutoCentavos)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{
                    color:
                      fila.reembolsadoCentavos > 0
                        ? "error.main"
                        : "text.secondary",
                  }}
                >
                  {fila.reembolsadoCentavos > 0
                    ? `-${formatearPesosCop(fila.reembolsadoCentavos)}`
                    : formatearPesosCop(0)}
                </TableCell>
                <TableCell align="right">
                  <Typography fontWeight={700} color="primary.main">
                    {formatearPesosCop(fila.recaudoNetoCentavos)}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Stack
                    direction="row"
                    spacing={1}
                    flexWrap="wrap"
                    gap={0.5}
                  >
                    {fila.cobradoHuerfanoCentavos > 0 && (
                      <Chip
                        size="small"
                        color="warning"
                        variant="outlined"
                        label={`Incluye pago huérfano ${formatearPesosCop(fila.cobradoHuerfanoCentavos)}`}
                      />
                    )}
                    {fila.reembolsadoHuerfanoCentavos > 0 && (
                      <Chip
                        size="small"
                        color="warning"
                        variant="outlined"
                        label={`Incluye reembolso huérfano ${formatearPesosCop(fila.reembolsadoHuerfanoCentavos)}`}
                      />
                    )}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>
                <Typography fontWeight={700}>Total</Typography>
              </TableCell>
              <TableCell align="right">
                <Typography fontWeight={700}>
                  {totalesRecaudo.cantidad}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography fontWeight={700}>
                  {formatearPesosCop(totalesRecaudo.bruto)}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography fontWeight={700} color="error.main">
                  -{formatearPesosCop(totalesRecaudo.reembolsado)}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography fontWeight={700} color="primary.main">
                  {formatearPesosCop(totalesRecaudo.neto)}
                </Typography>
              </TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </TableContainer>
    </Box>
  );
}
