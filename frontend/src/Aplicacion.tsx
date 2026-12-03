import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import RefreshIcon from "@mui/icons-material/Refresh";
import SearchIcon from "@mui/icons-material/Search";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Grid2,
  InputAdornment,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Toolbar,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DetalleClienteDrawer } from "./componentes/DetalleClienteDrawer";
import {
  METADATOS_ESTADO,
  METADATOS_SEVERIDAD,
  formatearPesosCop,
} from "./formateadores";
import type {
  EstadoCliente,
  ItemCarteraCliente,
  ReporteCartera,
} from "./tipos";

const FECHA_CORTE_DEFECTO = "2026-11-18";

type OpcionFiltro = "TODOS" | EstadoCliente;

export default function Aplicacion() {
  const [fechaCorte, setFechaCorte] = useState<string>(FECHA_CORTE_DEFECTO);
  const [reporte, setReporte] = useState<ReporteCartera | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [pestanaActiva, setPestanaActiva] = useState<number>(0);
  const [filtroEstado, setFiltroEstado] = useState<OpcionFiltro>("TODOS");
  const [busqueda, setBusqueda] = useState<string>("");
  const [clienteSeleccionado, setClienteSeleccionado] =
    useState<ItemCarteraCliente | null>(null);

  const cargarReporte = useCallback(async (corte: string) => {
    setCargando(true);
    setMensajeError(null);
    try {
      const respuesta = await fetch(
        `/api/cartera?cutoff=${encodeURIComponent(corte)}`,
      );
      if (!respuesta.ok) {
        const cuerpo = await respuesta.json().catch(() => ({}));
        throw new Error(cuerpo.error ?? `HTTP ${respuesta.status}`);
      }
      const datos = (await respuesta.json()) as ReporteCartera;
      setReporte(datos);
    } catch (error) {
      setMensajeError(
        error instanceof Error
          ? error.message
          : "No se pudo cargar el reporte de cartera.",
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarReporte(fechaCorte);
  }, [fechaCorte, cargarReporte]);

  const clientesFiltrados = useMemo(() => {
    if (!reporte) return [];
    const consulta = busqueda.trim().toLowerCase();
    return reporte.clientes.filter((cliente) => {
      if (filtroEstado !== "TODOS" && cliente.estado !== filtroEstado) {
        return false;
      }
      if (!consulta) return true;
      return (
        cliente.nombre.toLowerCase().includes(consulta) ||
        cliente.documento.toLowerCase().includes(consulta) ||
        cliente.plan.toLowerCase().includes(consulta) ||
        cliente.suscripcionId.toLowerCase().includes(consulta)
      );
    });
  }, [reporte, filtroEstado, busqueda]);

  const totalesRecaudo = useMemo(() => {
    if (!reporte) {
      return { bruto: 0, reembolsado: 0, neto: 0, cantidad: 0 };
    }
    return reporte.recaudoPorPeriodo.reduce(
      (acumulado, fila) => ({
        bruto: acumulado.bruto + fila.cobradoBrutoCentavos,
        reembolsado: acumulado.reembolsado + fila.reembolsadoCentavos,
        neto: acumulado.neto + fila.recaudoNetoCentavos,
        cantidad: acumulado.cantidad + fila.cantidadPagosAprobados,
      }),
      { bruto: 0, reembolsado: 0, neto: 0, cantidad: 0 },
    );
  }, [reporte]);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", pb: 6 }}>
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
                  if (evento.target.value) setFechaCorte(evento.target.value);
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
                onClick={() => setFechaCorte(FECHA_CORTE_DEFECTO)}
              >
                Corte 18 nov
              </Button>
            )}
            <Button
              variant="contained"
              color="secondary"
              size="small"
              startIcon={<RefreshIcon />}
              onClick={() => void cargarReporte(fechaCorte)}
            >
              Actualizar
            </Button>
          </Stack>
        </Toolbar>
      </AppBar>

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
              <Grid2 container spacing={2} sx={{ mb: 3 }}>
                <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
                  <Card>
                    <CardContent>
                      <Typography variant="caption" color="text.secondary">
                        Clientes activos/histórico
                      </Typography>
                      <Typography variant="h4" fontWeight={700}>
                        {reporte.totales.clientes}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Corte: {reporte.fechaCorte}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
                  <Card>
                    <CardContent>
                      <Typography variant="caption" color="text.secondary">
                        Al día
                      </Typography>
                      <Typography
                        variant="h4"
                        fontWeight={700}
                        color="success.main"
                      >
                        {reporte.totales.alDia}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Sin periodos pendientes
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
                  <Card
                    sx={{
                      cursor: "pointer",
                      borderColor:
                        filtroEstado === "EN_MORA" ? "error.main" : undefined,
                    }}
                    onClick={() => {
                      setPestanaActiva(0);
                      setFiltroEstado(
                        filtroEstado === "EN_MORA" ? "TODOS" : "EN_MORA",
                      );
                    }}
                  >
                    <CardContent>
                      <Typography variant="caption" color="text.secondary">
                        En mora (clic para filtrar)
                      </Typography>
                      <Typography
                        variant="h4"
                        fontWeight={700}
                        color="error.main"
                      >
                        {reporte.totales.enMora}
                      </Typography>
                      <Typography variant="caption" color="error.main">
                        Saldo:{" "}
                        {formatearPesosCop(
                          reporte.totales.saldoMoraTotalCentavos,
                        )}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
                  <Card>
                    <CardContent>
                      <Typography variant="caption" color="text.secondary">
                        Cancelados
                      </Typography>
                      <Typography variant="h4" fontWeight={700}>
                        {reporte.totales.cancelados}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Suscripción finalizada
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>

                <Grid2 size={{ xs: 12, sm: 12, md: 2.4 }}>
                  <Card>
                    <CardContent>
                      <Typography variant="caption" color="text.secondary">
                        Recaudo neto acumulado
                      </Typography>
                      <Typography
                        variant="h5"
                        fontWeight={700}
                        color="primary.main"
                        sx={{ mt: 0.5 }}
                      >
                        {formatearPesosCop(
                          reporte.totales.recaudoNetoTotalCentavos,
                        )}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Cobrado menos devuelto
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid2>
              </Grid2>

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
                  <Box sx={{ p: 2.5 }}>
                    <Stack
                      direction={{ xs: "column", md: "row" }}
                      spacing={2}
                      justifyContent="space-between"
                      alignItems={{ xs: "stretch", md: "center" }}
                      sx={{ mb: 2 }}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        flexWrap="wrap"
                        gap={1}
                      >
                        <Chip
                          label={`Todos (${reporte.totales.clientes})`}
                          color={
                            filtroEstado === "TODOS" ? "primary" : "default"
                          }
                          variant={
                            filtroEstado === "TODOS" ? "filled" : "outlined"
                          }
                          onClick={() => setFiltroEstado("TODOS")}
                        />
                        <Chip
                          label={`Solo en mora (${reporte.totales.enMora})`}
                          color="error"
                          variant={
                            filtroEstado === "EN_MORA" ? "filled" : "outlined"
                          }
                          onClick={() => setFiltroEstado("EN_MORA")}
                        />
                        <Chip
                          label={`Al día (${reporte.totales.alDia})`}
                          color="success"
                          variant={
                            filtroEstado === "AL_DIA" ? "filled" : "outlined"
                          }
                          onClick={() => setFiltroEstado("AL_DIA")}
                        />
                        <Chip
                          label={`Cancelados (${reporte.totales.cancelados})`}
                          variant={
                            filtroEstado === "CANCELADO" ? "filled" : "outlined"
                          }
                          onClick={() => setFiltroEstado("CANCELADO")}
                        />
                      </Stack>

                      <TextField
                        size="small"
                        placeholder="Buscar por nombre, documento o plan..."
                        value={busqueda}
                        onChange={(evento) => setBusqueda(evento.target.value)}
                        sx={{ minWidth: { xs: "100%", md: 300 } }}
                        InputProps={{
                          startAdornment: (
                            <InputAdornment position="start">
                              <SearchIcon fontSize="small" />
                            </InputAdornment>
                          ),
                        }}
                      />
                    </Stack>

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
                          {clientesFiltrados.map((cliente) => {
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
                                  <Typography
                                    variant="caption"
                                    color="text.secondary"
                                  >
                                    CC {cliente.documento} ·{" "}
                                    {cliente.suscripcionId}
                                  </Typography>
                                </TableCell>
                                <TableCell>
                                  <Typography variant="body2">
                                    {cliente.plan}
                                  </Typography>
                                  <Typography
                                    variant="caption"
                                    color="text.secondary"
                                  >
                                    {formatearPesosCop(
                                      cliente.valorPlanCentavos,
                                    )}
                                    /mes
                                  </Typography>
                                </TableCell>
                                <TableCell align="center">
                                  {cliente.diaCobro}
                                </TableCell>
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
                                        Debe:{" "}
                                        {cliente.periodosAdeudados.join(", ")}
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
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                    >
                                      Cancelada antes del corte. Sin periodos
                                      exigibles sin cubrir.
                                    </Typography>
                                  ) : (
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                    >
                                      {cliente.periodos.length} periodo(s)
                                      exigible(s) cubierto(s).
                                    </Typography>
                                  )}
                                </TableCell>
                                <TableCell align="right">
                                  <Typography
                                    variant="body2"
                                    fontWeight={
                                      cliente.montoAdeudadoCentavos > 0
                                        ? 700
                                        : 400
                                    }
                                    color={
                                      cliente.montoAdeudadoCentavos > 0
                                        ? "error.main"
                                        : "text.secondary"
                                    }
                                  >
                                    {formatearPesosCop(
                                      cliente.montoAdeudadoCentavos,
                                    )}
                                  </Typography>
                                </TableCell>
                                <TableCell align="right">
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() =>
                                      setClienteSeleccionado(cliente)
                                    }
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
                  </Box>
                )}

                {pestanaActiva === 1 && (
                  <Box sx={{ p: 2.5 }}>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mb: 2 }}
                    >
                      Resumen mensual de pagos aprobados menos devoluciones hasta
                      la fecha de corte ({reporte.fechaCorte}). Las etiquetas
                      indican movimientos sin cliente asociado en{" "}
                      <code>clientes.csv</code>.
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
                          {reporte.recaudoPorPeriodo.map((fila) => (
                            <TableRow key={fila.periodo} hover>
                              <TableCell>
                                <Typography fontWeight={600}>
                                  {fila.periodo}
                                </Typography>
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
                                <Typography
                                  fontWeight={700}
                                  color="primary.main"
                                >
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
                )}

                {pestanaActiva === 2 && (
                  <Box sx={{ p: 2.5 }}>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mb: 2 }}
                    >
                      Situaciones atípicas detectadas en los eventos que
                      requieren gestión o validación del equipo de cartera.
                    </Typography>
                    <Stack spacing={1.5}>
                      {reporte.casosParaRevisar.map((caso) => {
                        const severidad = METADATOS_SEVERIDAD[caso.severidad];
                        return (
                          <Paper
                            key={caso.id}
                            variant="outlined"
                            sx={{ p: 2 }}
                          >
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
                                <Chip
                                  size="small"
                                  variant="outlined"
                                  label={caso.categoria}
                                />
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
                                  Monto involucrado:{" "}
                                  {formatearPesosCop(caso.montoCentavos)}
                                </Typography>
                              )}
                            </Stack>

                            <Typography
                              variant="subtitle1"
                              fontWeight={600}
                              sx={{ mt: 1 }}
                            >
                              {caso.titulo}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {caso.descripcion}
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{ mt: 1, color: "secondary.main" }}
                            >
                              <strong>Acción sugerida:</strong>{" "}
                              {caso.accionSugerida}
                            </Typography>
                          </Paper>
                        );
                      })}
                    </Stack>
                  </Box>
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
