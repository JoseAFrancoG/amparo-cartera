import type { FastifyInstance } from "fastify";
import { grupoConexiones } from "../db/conexion.js";
import type { EstadoCliente } from "../dominio/tipos.js";
import { obtenerReporteCartera } from "../servicios/servicioCartera.js";

const FECHA_CORTE_DEFECTO = "2026-11-18";
const EXPRESION_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export async function rutasCartera(aplicacion: FastifyInstance): Promise<void> {
  aplicacion.get("/api/health", async (_solicitud, respuesta) => {
    await grupoConexiones.query("SELECT 1");
    return respuesta.send({ ok: true });
  });

  aplicacion.get<{
    Querystring: { cutoff?: string; status?: EstadoCliente };
  }>("/api/cartera", async (solicitud, respuesta) => {
    const fechaCorte = solicitud.query.cutoff ?? FECHA_CORTE_DEFECTO;
    if (!EXPRESION_FECHA.test(fechaCorte)) {
      return respuesta.status(400).send({
        error: "El parámetro cutoff debe tener formato AAAA-MM-DD",
      });
    }

    const reporte = await obtenerReporteCartera(fechaCorte);
    const filtroEstado = solicitud.query.status;

    if (filtroEstado) {
      return respuesta.send({
        ...reporte,
        clientes: reporte.clientes.filter(
          (cliente) => cliente.estado === filtroEstado,
        ),
      });
    }

    return respuesta.send(reporte);
  });
}
