import type { Pool } from "pg";
import { calcularCartera } from "../dominio/calculadorCartera.js";
import type { ReporteCartera } from "../dominio/tipos.js";
import { cargarDatosCartera } from "../repositorios/repositorioCartera.js";

export type ServicioCartera = ReturnType<typeof crearServicioCartera>;

interface DependenciasCartera {
  pool: Pool;
}

export function crearServicioCartera(dependencias: DependenciasCartera) {
  return {
    async obtenerReporte(fechaCorte: string): Promise<ReporteCartera> {
      const datos = await cargarDatosCartera(dependencias.pool);
      return calcularCartera({ ...datos, fechaCorte });
    },

    async verificarSalud(): Promise<void> {
      await dependencias.pool.query("SELECT 1");
    },
  };
}
