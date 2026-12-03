import type { FastifyPluginAsync } from "fastify";
import type { EventoWebhookCrudo } from "../dominio/tipos.js";
import type { ServicioIngesta } from "../servicios/servicioIngesta.js";

interface OpcionesRutasWebhooks {
  servicioIngesta: ServicioIngesta;
}

// Contrato mínimo de PagoNorte. Los campos internos de `data` se validan y
// clasifican en el normalizador (eventos incompletos van a cuarentena), por
// eso `data` es opcional: un evento sin carga útil se registra para revisión.
const esquemaEvento = {
  body: {
    type: "object",
    required: ["id", "api_version", "type", "created_at"],
    properties: {
      id: { type: "string", minLength: 1 },
      api_version: { type: "string", minLength: 1 },
      type: { type: "string", minLength: 1 },
      created_at: { type: "string", minLength: 1 },
      data: { type: ["object", "null"] },
    },
    additionalProperties: true,
  },
};

export const rutasWebhooks: FastifyPluginAsync<OpcionesRutasWebhooks> = async (
  aplicacion,
  opciones,
) => {
  aplicacion.post<{ Body: EventoWebhookCrudo }>(
    "/webhooks/pagonorte",
    { schema: esquemaEvento },
    async (solicitud) => {
      return opciones.servicioIngesta.ingerirEvento(solicitud.body);
    },
  );
};
