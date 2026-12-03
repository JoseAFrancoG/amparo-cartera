import type { FastifyPluginAsync } from "fastify";
import type { EventoWebhookCrudo } from "../dominio/tipos.js";
import { ErrorValidacion } from "../errores.js";
import type { ServicioIngesta } from "../servicios/servicioIngesta.js";

interface OpcionesRutasWebhooks {
  servicioIngesta: ServicioIngesta;
}

export const rutasWebhooks: FastifyPluginAsync<OpcionesRutasWebhooks> = async (
  aplicacion,
  opciones,
) => {
  aplicacion.post<{ Body: EventoWebhookCrudo }>(
    "/webhooks/pagonorte",
    async (solicitud) => {
      const cuerpo = solicitud.body;

      if (
        !cuerpo ||
        typeof cuerpo.id !== "string" ||
        typeof cuerpo.type !== "string"
      ) {
        throw new ErrorValidacion("Carga útil inválida: falta id o type");
      }

      return opciones.servicioIngesta.ingerirEvento(cuerpo);
    },
  );
};
