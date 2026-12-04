import SearchIcon from "@mui/icons-material/Search";
import {
  Box,
  Chip,
  InputAdornment,
  Stack,
  TextField,
} from "@mui/material";
import type { FiltrosCartera } from "../hooks/useFiltrosCartera";
import type { ItemCarteraCliente, ReporteCartera } from "../tipos";
import { TablaClientes } from "./TablaClientes";

interface PropiedadesPanelClientes {
  totales: ReporteCartera["totales"];
  filtros: FiltrosCartera;
  alVerDetalle: (cliente: ItemCarteraCliente) => void;
}

export function PanelClientes({
  totales,
  filtros,
  alVerDetalle,
}: PropiedadesPanelClientes) {
  return (
    <Box sx={{ p: 2.5 }}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", md: "center" }}
        sx={{ mb: 2 }}
      >
        <Stack direction="row" spacing={1} flexWrap="wrap" gap={1}>
          <Chip
            label={`Todos (${totales.clientes})`}
            color={filtros.filtroEstado === "TODOS" ? "primary" : "default"}
            variant={filtros.filtroEstado === "TODOS" ? "filled" : "outlined"}
            onClick={() => filtros.setFiltroEstado("TODOS")}
          />
          <Chip
            label={`Solo en mora (${totales.enMora})`}
            color="error"
            variant={filtros.filtroEstado === "EN_MORA" ? "filled" : "outlined"}
            onClick={() => filtros.setFiltroEstado("EN_MORA")}
          />
          <Chip
            label={`Al día (${totales.alDia})`}
            color="success"
            variant={filtros.filtroEstado === "AL_DIA" ? "filled" : "outlined"}
            onClick={() => filtros.setFiltroEstado("AL_DIA")}
          />
          <Chip
            label={`Cancelados (${totales.cancelados})`}
            variant={
              filtros.filtroEstado === "CANCELADO" ? "filled" : "outlined"
            }
            onClick={() => filtros.setFiltroEstado("CANCELADO")}
          />
        </Stack>

        <TextField
          size="small"
          placeholder="Buscar por nombre, documento o plan..."
          value={filtros.busqueda}
          onChange={(evento) => filtros.setBusqueda(evento.target.value)}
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

      <TablaClientes
        clientes={filtros.clientesFiltrados}
        alVerDetalle={alVerDetalle}
      />
    </Box>
  );
}
