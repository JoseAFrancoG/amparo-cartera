import { grupoConexiones } from "../db/conexion.js";
import { normalizarEventoWebhook } from "../dominio/normalizadorEventos.js";
import type { EventoWebhookCrudo } from "../dominio/tipos.js";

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

export async function ingerirEventoWebhook(
  evento: EventoWebhookCrudo,
): Promise<ResultadoIngesta> {
  const clienteDb = await grupoConexiones.connect();

  try {
    await clienteDb.query("BEGIN");

    const normalizado = normalizarEventoWebhook(evento);
    const estadoInicial =
      normalizado.clase === "cuarentena"
        ? "cuarentena"
        : normalizado.clase === "tipo_desconocido"
          ? "ignorado"
          : "procesado";

    const nota =
      normalizado.clase === "cuarentena" ||
      normalizado.clase === "tipo_desconocido"
        ? normalizado.motivo
        : null;

    // 1. Idempotencia por id del evento (reintentos conservan el mismo id)
    const insercionEvento = await clienteDb.query(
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
        estadoInicial,
        nota,
      ],
    );

    if (insercionEvento.rowCount === 0) {
      await clienteDb.query("COMMIT");
      return { estado: "evento_duplicado", eventoId: evento.id };
    }

    // 2. Idempotencia por objeto de negocio (reemisiones tienen nuevo id pero conservan payment_id/refund_id)
    if (normalizado.clase === "pago") {
      const pago = normalizado.pago;
      const esExitoso = pago.estado === "payment.succeeded";
      const resultado = await clienteDb.query(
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
          evento.id,
        ],
      );

      await clienteDb.query("COMMIT");
      if (resultado.rowCount === 0) {
        return {
          estado: "objeto_duplicado",
          eventoId: evento.id,
          nota: `Pago ${pago.pagoId} ya registrado previamente.`,
        };
      }
      return { estado: "procesado", eventoId: evento.id };
    }

    if (normalizado.clase === "reembolso") {
      const reembolso = normalizado.reembolso;
      const resultado = await clienteDb.query(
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
          evento.id,
        ],
      );

      await clienteDb.query("COMMIT");
      if (resultado.rowCount === 0) {
        return { estado: "objeto_duplicado", eventoId: evento.id };
      }
      return { estado: "procesado", eventoId: evento.id };
    }

    if (normalizado.clase === "disputa") {
      const disputa = normalizado.disputa;
      const resultado = await clienteDb.query(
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
          evento.id,
        ],
      );

      await clienteDb.query("COMMIT");
      if (resultado.rowCount === 0) {
        return { estado: "objeto_duplicado", eventoId: evento.id };
      }
      return { estado: "procesado", eventoId: evento.id };
    }

    if (normalizado.clase === "cancelacion") {
      const cancelacion = normalizado.cancelacion;
      await clienteDb.query(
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
          evento.id,
        ],
      );

      await clienteDb.query("COMMIT");
      return { estado: "procesado", eventoId: evento.id };
    }

    await clienteDb.query("COMMIT");
    return {
      estado: normalizado.clase === "cuarentena" ? "cuarentena" : "ignorado",
      eventoId: evento.id,
      nota: normalizado.motivo,
    };
  } catch (error) {
    await clienteDb.query("ROLLBACK");
    throw error;
  } finally {
    clienteDb.release();
  }
}
