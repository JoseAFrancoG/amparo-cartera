import type { Pool } from "pg";
import { assertNever } from "../comun/assertNever.js";
import { enTransaccion } from "../db/unidadDeTrabajo.js";
import { normalizarEventoWebhook } from "../dominio/normalizadorEventos.js";
import type { ResultadoEventoNormalizado } from "../dominio/normalizadorEventos.js";
import type { EventoWebhookCrudo } from "../dominio/tipos.js";
import {
  crearRepositorioIngesta,
  type MetadatosEvento,
  type RepositorioIngesta,
} from "../repositorios/repositorioIngesta.js";

export interface ResultadoIngesta {
  estado:
    | "procesado"
    | "evento_duplicado"
    | "objeto_duplicado"
    | "cuarentena"
    | "ignorado";
  eventoId: string;
  nota?: string;
}

export type ServicioIngesta = ReturnType<typeof crearServicioIngesta>;

interface DependenciasIngesta {
  pool: Pool;
}

export function crearServicioIngesta(dependencias: DependenciasIngesta) {
  return {
    async ingerirEvento(
      evento: EventoWebhookCrudo,
    ): Promise<ResultadoIngesta> {
      return enTransaccion(dependencias.pool, async (ejecutor) => {
        const repositorio = crearRepositorioIngesta(ejecutor);
        const normalizado = normalizarEventoWebhook(evento);

        const esNuevo = await repositorio.registrarEventoSiEsNuevo(
          evento,
          obtenerMetadatos(normalizado),
        );

        if (!esNuevo) {
          return { estado: "evento_duplicado", eventoId: evento.id };
        }

        return persistirNormalizado(normalizado, repositorio, evento.id);
      });
    },
  };
}

function obtenerMetadatos(
  normalizado: ResultadoEventoNormalizado,
): MetadatosEvento {
  switch (normalizado.clase) {
    case "cuarentena":
      return {
        estadoProcesamiento: "cuarentena",
        notaProcesamiento: normalizado.motivo,
      };
    case "tipo_desconocido":
      return {
        estadoProcesamiento: "ignorado",
        notaProcesamiento: normalizado.motivo,
      };
    default:
      return { estadoProcesamiento: "procesado", notaProcesamiento: null };
  }
}

async function persistirNormalizado(
  normalizado: ResultadoEventoNormalizado,
  repositorio: RepositorioIngesta,
  eventoId: string,
): Promise<ResultadoIngesta> {
  switch (normalizado.clase) {
    case "pago": {
      const registrado = await repositorio.registrarPagoSiEsNuevo(
        normalizado.pago,
        eventoId,
      );
      return registrado
        ? { estado: "procesado", eventoId }
        : {
            estado: "objeto_duplicado",
            eventoId,
            nota: `Pago ${normalizado.pago.pagoId} ya registrado previamente.`,
          };
    }

    case "reembolso": {
      const registrado = await repositorio.registrarReembolsoSiEsNuevo(
        normalizado.reembolso,
        eventoId,
      );
      return registrado
        ? { estado: "procesado", eventoId }
        : { estado: "objeto_duplicado", eventoId };
    }

    case "disputa": {
      const registrada = await repositorio.registrarDisputaSiEsNueva(
        normalizado.disputa,
        eventoId,
      );
      return registrada
        ? { estado: "procesado", eventoId }
        : { estado: "objeto_duplicado", eventoId };
    }

    case "cancelacion": {
      await repositorio.registrarCancelacion(
        normalizado.cancelacion,
        eventoId,
      );
      return { estado: "procesado", eventoId };
    }

    case "cuarentena":
      return { estado: "cuarentena", eventoId, nota: normalizado.motivo };

    case "tipo_desconocido":
      return { estado: "ignorado", eventoId, nota: normalizado.motivo };

    default:
      return assertNever(normalizado);
  }
}
