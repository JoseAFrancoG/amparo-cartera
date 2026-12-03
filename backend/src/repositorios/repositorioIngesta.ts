import type { Ejecutor } from "../db/unidadDeTrabajo.js";
import type {
  EventoWebhookCrudo,
  RegistroCancelacion,
  RegistroDisputa,
  RegistroPago,
  RegistroReembolso,
} from "../dominio/tipos.js";

export interface MetadatosEvento {
  estadoProcesamiento: string;
  notaProcesamiento: string | null;
}

/** Registros normalizados antes de que el repositorio estampe el evento origen. */
type PagoNuevo = Omit<RegistroPago, "primerEventoId">;
type ReembolsoNuevo = Omit<RegistroReembolso, "primerEventoId">;
type DisputaNueva = Omit<RegistroDisputa, "primerEventoId">;
type CancelacionNueva = Omit<RegistroCancelacion, "primerEventoId">;

export type RepositorioIngesta = ReturnType<typeof crearRepositorioIngesta>;

/**
 * Operaciones de escritura de la ingesta. Recibe un `Ejecutor` (conexión
 * transaccional) para que el servicio controle la unidad de trabajo.
 * Devuelve `false` cuando el objeto ya existía (idempotencia por PK).
 */
export function crearRepositorioIngesta(ejecutor: Ejecutor) {
  return {
    async registrarEventoSiEsNuevo(
      evento: EventoWebhookCrudo,
      metadatos: MetadatosEvento,
    ): Promise<boolean> {
      const { rowCount } = await ejecutor.query(
        `INSERT INTO eventos_webhook (
          id, api_version, type, created_at, data, estado_procesamiento, nota_procesamiento
        ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
        ON CONFLICT (id) DO NOTHING
        RETURNING id`,
        [
          evento.id,
          evento.api_version,
          evento.type,
          evento.created_at,
          JSON.stringify(evento.data ?? {}),
          metadatos.estadoProcesamiento,
          metadatos.notaProcesamiento,
        ],
      );

      return (rowCount ?? 0) > 0;
    },

    async registrarPagoSiEsNuevo(
      pago: PagoNuevo,
      primerEventoId: string,
    ): Promise<boolean> {
      const esExitoso = pago.estado === "payment.succeeded";
      const { rowCount } = await ejecutor.query(
        `INSERT INTO pagos (
          payment_id, subscription_id, customer_document, type, amount,
          currency, billing_period, failure_code, paid_at, failed_at, api_version, primer_evento_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (payment_id) DO NOTHING
        RETURNING payment_id`,
        [
          pago.pagoId,
          pago.suscripcionId,
          pago.documentoCliente,
          pago.estado,
          pago.montoCentavos,
          pago.moneda,
          pago.periodoFacturacion,
          pago.codigoFallo,
          esExitoso ? pago.ocurridoEn : null,
          esExitoso ? null : pago.ocurridoEn,
          pago.versionApi,
          primerEventoId,
        ],
      );

      return (rowCount ?? 0) > 0;
    },

    async registrarReembolsoSiEsNuevo(
      reembolso: ReembolsoNuevo,
      primerEventoId: string,
    ): Promise<boolean> {
      const { rowCount } = await ejecutor.query(
        `INSERT INTO reembolsos (
          refund_id, payment_id, amount, currency, reason, refunded_at, primer_evento_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (refund_id) DO NOTHING
        RETURNING refund_id`,
        [
          reembolso.reembolsoId,
          reembolso.pagoId,
          reembolso.montoCentavos,
          reembolso.moneda,
          reembolso.motivo,
          reembolso.reembolsadoEn,
          primerEventoId,
        ],
      );

      return (rowCount ?? 0) > 0;
    },

    async registrarDisputaSiEsNueva(
      disputa: DisputaNueva,
      primerEventoId: string,
    ): Promise<boolean> {
      const { rowCount } = await ejecutor.query(
        `INSERT INTO disputas (
          dispute_id, payment_id, amount, currency, reason, opened_at, primer_evento_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (dispute_id) DO NOTHING
        RETURNING dispute_id`,
        [
          disputa.disputaId,
          disputa.pagoId,
          disputa.montoCentavos,
          disputa.moneda,
          disputa.motivo,
          disputa.abiertaEn,
          primerEventoId,
        ],
      );

      return (rowCount ?? 0) > 0;
    },

    async registrarCancelacion(
      cancelacion: CancelacionNueva,
      primerEventoId: string,
    ): Promise<void> {
      await ejecutor.query(
        `INSERT INTO cancelaciones (
          subscription_id, customer_document, reason, effective_at, primer_evento_id
        ) VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (subscription_id) DO UPDATE SET
          effective_at = LEAST(cancelaciones.effective_at, EXCLUDED.effective_at)`,
        [
          cancelacion.suscripcionId,
          cancelacion.documentoCliente,
          cancelacion.motivo,
          cancelacion.efectivaEn,
          primerEventoId,
        ],
      );
    },
  };
}
