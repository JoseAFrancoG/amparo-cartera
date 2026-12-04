import { Grid2 } from "@mui/material";
import { formatearPesosCop } from "../formateadores";
import type { OpcionFiltro, ReporteCartera } from "../tipos";
import { TarjetaResumen } from "./TarjetaResumen";

interface PropiedadesTarjetasResumen {
  totales: ReporteCartera["totales"];
  fechaCorte: string;
  filtroEstado: OpcionFiltro;
  alAlternarMora: () => void;
}

export function TarjetasResumen({
  totales,
  fechaCorte,
  filtroEstado,
  alAlternarMora,
}: PropiedadesTarjetasResumen) {
  return (
    <Grid2 container spacing={2} sx={{ mb: 3 }}>
      <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
        <TarjetaResumen
          etiqueta="Clientes activos/histórico"
          valor={totales.clientes}
          detalle={`Corte: ${fechaCorte}`}
        />
      </Grid2>

      <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
        <TarjetaResumen
          etiqueta="Al día"
          valor={totales.alDia}
          colorValor="success.main"
          detalle="Sin periodos pendientes"
        />
      </Grid2>

      <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
        <TarjetaResumen
          etiqueta="En mora (clic para filtrar)"
          valor={totales.enMora}
          colorValor="error.main"
          colorDetalle="error.main"
          detalle={`Saldo: ${formatearPesosCop(totales.saldoMoraTotalCentavos)}`}
          resaltada={filtroEstado === "EN_MORA"}
          alHacerClic={alAlternarMora}
        />
      </Grid2>

      <Grid2 size={{ xs: 12, sm: 6, md: 2.4 }}>
        <TarjetaResumen
          etiqueta="Cancelados"
          valor={totales.cancelados}
          detalle="Suscripción finalizada"
        />
      </Grid2>

      <Grid2 size={{ xs: 12, sm: 12, md: 2.4 }}>
        <TarjetaResumen
          etiqueta="Recaudo neto acumulado"
          valor={formatearPesosCop(totales.recaudoNetoTotalCentavos)}
          colorValor="primary.main"
          varianteValor="h5"
          detalle="Cobrado menos devuelto"
        />
      </Grid2>
    </Grid2>
  );
}
