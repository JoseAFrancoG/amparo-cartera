import type { FastifyInstance } from "fastify";
import type { EventoWebhookCrudo } from "../dominio/tipos.js";
import { ingerirEventoWebhook } from "../servicios/servicioIngesta.js";

export async function rutasWebhooks(aplicacion: FastifyInstance): Promise<void> {
  aplicacion.post<{ Body: EventoWebhookCrudo }>(
    "/webhooks/pagonorte",
    async (solicitud, respuesta) => {
      const cuerpo = solicitud.body;

      if (
        !cuerpo ||
        typeof cuerpo.id !== "string" ||
        typeof cuerpo.type !== "string"
      ) {
        return respuesta.status(400).send({
          error: "Carga útil inválida: falta id o type",
        });
      }

      const resultado = await ingerirEventoWebhook(cuerpo);
      return respuesta.status(200).send(resultado);
    },
  );
}
