import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  Alert,
  Box,
  CircularProgress,
  Container,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { DetalleClienteDrawer } from "./componentes/DetalleClienteDrawer";
import { Encabezado } from "./componentes/Encabezado";
import { PanelCasosRevision } from "./componentes/PanelCasosRevision";
import { PanelClientes } from "./componentes/PanelClientes";
import { PanelRecaudo } from "./componentes/PanelRecaudo";
import { TarjetasResumen } from "./componentes/TarjetasResumen";
import { FECHA_CORTE_DEFECTO } from "./constantes";
import { useFiltrosCartera } from "./hooks/useFiltrosCartera";
import { useReporteCartera } from "./hooks/useReporteCartera";
import type { ItemCarteraCliente } from "./tipos";

export default function Aplicacion() {
  const [fechaCorte, setFechaCorte] = useState<string>(FECHA_CORTE_DEFECTO);
  const [pestanaActiva, setPestanaActiva] = useState<number>(0);
  const [clienteSeleccionado, setClienteSeleccionado] =
    useState<ItemCarteraCliente | null>(null);

  const { reporte, cargando, mensajeError, recargar } =
    useReporteCartera(fechaCorte);
  const filtros = useFiltrosCartera(reporte?.clientes);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", pb: 6 }}>
      <Encabezado
        fechaCorte={fechaCorte}
        cargando={cargando}
        alCambiarFecha={setFechaCorte}
        alActualizar={recargar}
      />

      <Container maxWidth="xl" sx={{ mt: 3 }}>
        {mensajeError && (
          <Alert severity="error" sx={{ mb: 3 }}>
            Error consultando el servicio de cartera: {mensajeError}
          </Alert>
        )}

        {cargando && !reporte ? (
          <Stack alignItems="center" justifyContent="center" sx={{ py: 10 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Calculando estado de cartera al {fechaCorte}...
            </Typography>
          </Stack>
        ) : (
          reporte && (
            <>
              <TarjetasResumen
                totales={reporte.totales}
                fechaCorte={reporte.fechaCorte}
                filtroEstado={filtros.filtroEstado}
                alAlternarMora={() => {
                  setPestanaActiva(0);
                  filtros.alternarMora();
                }}
              />

              <Paper variant="outlined" sx={{ mb: 3 }}>
                <Tabs
                  value={pestanaActiva}
                  onChange={(_evento, siguiente) => setPestanaActiva(siguiente)}
                  variant="scrollable"
                  scrollButtons="auto"
                  sx={{ borderBottom: 1, borderColor: "divider", px: 2 }}
                >
                  <Tab label={`Clientes (${reporte.totales.clientes})`} />
                  <Tab
                    label={`Recaudo neto por periodo (${reporte.recaudoPorPeriodo.length})`}
                  />
                  <Tab
                    icon={<WarningAmberIcon fontSize="small" color="warning" />}
                    iconPosition="start"
                    label={`Casos para revisar (${reporte.totales.casosParaRevisar})`}
                  />
                </Tabs>

                {pestanaActiva === 0 && (
                  <PanelClientes
                    totales={reporte.totales}
                    filtros={filtros}
                    alVerDetalle={setClienteSeleccionado}
                  />
                )}

                {pestanaActiva === 1 && (
                  <PanelRecaudo
                    fechaCorte={reporte.fechaCorte}
                    filas={reporte.recaudoPorPeriodo}
                  />
                )}

                {pestanaActiva === 2 && (
                  <PanelCasosRevision casos={reporte.casosParaRevisar} />
                )}
              </Paper>
            </>
          )
        )}
      </Container>

      <DetalleClienteDrawer
        cliente={clienteSeleccionado}
        alCerrar={() => setClienteSeleccionado(null)}
      />
    </Box>
  );
}
