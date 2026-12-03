import type { FastifyPluginAsync } from "fastify";
import type { EstadoCliente } from "../dominio/tipos.js";
import { ErrorValidacion } from "../errores.js";
import type { ServicioCartera } from "../servicios/servicioCartera.js";

const FECHA_CORTE_DEFECTO = "2026-11-18";
const EXPRESION_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Además del formato AAAA-MM-DD, verifica que sea una fecha de calendario
 * real (rechaza meses 13+, días 32+ y fechas como 2026-02-31).
 */
function esFechaValida(fecha: string): boolean {
  const coincidencia = EXPRESION_FECHA.exec(fecha);
  if (!coincidencia) return false;

  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));

  return (
    fechaUtc.getUTCFullYear() === anio &&
    fechaUtc.getUTCMonth() === mes - 1 &&
    fechaUtc.getUTCDate() === dia
  );
}

const esquemaCartera = {
  querystring: {
    type: "object",
    properties: {
      cutoff: { type: "string" },
      status: { type: "string", enum: ["AL_DIA", "EN_MORA", "CANCELADO"] },
    },
    additionalProperties: false,
  },
};

interface OpcionesRutasCartera {
  servicioCartera: ServicioCartera;
}

export const rutasCartera: FastifyPluginAsync<OpcionesRutasCartera> = async (
  aplicacion,
  opciones,
) => {
  aplicacion.get("/api/health", async () => {
    await opciones.servicioCartera.verificarSalud();
    return { ok: true };
  });

  aplicacion.get<{
    Querystring: { cutoff?: string; status?: EstadoCliente };
  }>(
    "/api/cartera",
    { schema: esquemaCartera },
    async (solicitud) => {
      const fechaCorte = solicitud.query.cutoff ?? FECHA_CORTE_DEFECTO;
      if (!esFechaValida(fechaCorte)) {
        throw new ErrorValidacion(
          "El parámetro cutoff debe ser una fecha válida con formato AAAA-MM-DD",
        );
      }

      const reporte = await opciones.servicioCartera.obtenerReporte(fechaCorte);
      const filtroEstado = solicitud.query.status;

      if (filtroEstado) {
        return {
          ...reporte,
          clientes: reporte.clientes.filter(
            (cliente) => cliente.estado === filtroEstado,
          ),
        };
      }

      return reporte;
    },
  );
};
