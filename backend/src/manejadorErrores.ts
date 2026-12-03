import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { ErrorDominio } from "./errores.js";

/**
 * Punto único de traducción error -> respuesta HTTP.
 * - Errores de dominio: se exponen con su código (400, 404, etc.).
 * - Errores de validación de esquema de Fastify/Ajv: 400 con detalle.
 * - Cualquier otro error: se registra y se responde 500 sin filtrar internos.
 */
export function registrarManejadorErrores(aplicacion: FastifyInstance): void {
  aplicacion.setErrorHandler(
    (
      error: FastifyError,
      solicitud: FastifyRequest,
      respuesta: FastifyReply,
    ) => {
      if (error instanceof ErrorDominio) {
        return respuesta
          .status(error.statusCode)
          .send({ error: error.message });
      }

      if (error.validation) {
        return respuesta.status(400).send({
          error: "Solicitud inválida",
          detalles: error.validation,
        });
      }

      solicitud.log.error(error);
      return respuesta.status(500).send({ error: "Error interno del servidor" });
    },
  );
}
