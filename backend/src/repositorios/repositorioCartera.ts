import type { Pool } from "pg";
import type {
  EstadoPago,
  RegistroCancelacion,
  RegistroCliente,
  RegistroDisputa,
  RegistroEventoCuarentena,
  RegistroPago,
  RegistroReembolso,
} from "../dominio/tipos.js";

export interface DatosCartera {
  clientes: RegistroCliente[];
  pagos: RegistroPago[];
  reembolsos: RegistroReembolso[];
  disputas: RegistroDisputa[];
  cancelaciones: RegistroCancelacion[];
  eventosCuarentena: RegistroEventoCuarentena[];
}

/**
 * Lectura de todo el estado persistido que necesita el cálculo de cartera.
 * Aísla el SQL y el mapeo fila -> dominio; el cálculo queda como función pura.
 */
export async function cargarDatosCartera(pool: Pool): Promise<DatosCartera> {
  const [
    resClientes,
    resPagos,
    resReembolsos,
    resDisputas,
    resCancelaciones,
    resCuarentena,
  ] = await Promise.all([
    pool.query<{
      subscription_id: string;
      documento: string;
      nombre: string;
      plan: string;
      valor_plan_centavos: number;
      fecha_inicio: string;
      dia_cobro: number;
    }>(
      `SELECT subscription_id, documento, nombre, plan, valor_plan_centavos,
              to_char(fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio, dia_cobro
       FROM clientes
       ORDER BY documento ASC`,
    ),
    pool.query<{
      payment_id: string;
      subscription_id: string;
      customer_document: string;
      type: EstadoPago;
      amount: string;
      currency: string;
      billing_period: string;
      failure_code: string | null;
      paid_at: Date | null;
      failed_at: Date | null;
      api_version: string;
      primer_evento_id: string;
    }>(`SELECT * FROM pagos`),
    pool.query<{
      refund_id: string;
      payment_id: string;
      amount: string;
      currency: string;
      reason: string | null;
      refunded_at: Date;
      primer_evento_id: string;
    }>(`SELECT * FROM reembolsos`),
    pool.query<{
      dispute_id: string;
      payment_id: string;
      amount: string;
      currency: string;
      reason: string | null;
      opened_at: Date;
      primer_evento_id: string;
    }>(`SELECT * FROM disputas`),
    pool.query<{
      subscription_id: string;
      customer_document: string;
      reason: string | null;
      effective_at: Date;
      primer_evento_id: string;
    }>(`SELECT * FROM cancelaciones`),
    pool.query<{
      id: string;
      api_version: string;
      type: string;
      created_at: Date;
      data: Record<string, unknown>;
      estado_procesamiento: string;
      nota_procesamiento: string | null;
    }>(
      `SELECT id, api_version, type, created_at, data, estado_procesamiento, nota_procesamiento
       FROM eventos_webhook
       WHERE estado_procesamiento IN ('cuarentena', 'ignorado')`,
    ),
  ]);

  const clientes: RegistroCliente[] = resClientes.rows.map((fila) => ({
    suscripcionId: fila.subscription_id,
    documento: fila.documento,
    nombre: fila.nombre,
    plan: fila.plan,
    valorPlanCentavos: fila.valor_plan_centavos,
    fechaInicio: fila.fecha_inicio,
    diaCobro: fila.dia_cobro,
  }));

  const pagos: RegistroPago[] = resPagos.rows.map((fila) => {
    const fechaMovimiento = fila.paid_at ?? fila.failed_at;
    return {
      pagoId: fila.payment_id,
      suscripcionId: fila.subscription_id,
      documentoCliente: fila.customer_document,
      estado: fila.type,
      montoCentavos: Number(fila.amount),
      moneda: fila.currency,
      periodoFacturacion: fila.billing_period,
      codigoFallo: fila.failure_code,
      ocurridoEn: fechaMovimiento
        ? fechaMovimiento.toISOString()
        : new Date(0).toISOString(),
      versionApi: fila.api_version,
      primerEventoId: fila.primer_evento_id,
    };
  });

  const reembolsos: RegistroReembolso[] = resReembolsos.rows.map((fila) => ({
    reembolsoId: fila.refund_id,
    pagoId: fila.payment_id,
    montoCentavos: Number(fila.amount),
    moneda: fila.currency,
    motivo: fila.reason,
    reembolsadoEn: fila.refunded_at.toISOString(),
    primerEventoId: fila.primer_evento_id,
  }));

  const disputas: RegistroDisputa[] = resDisputas.rows.map((fila) => ({
    disputaId: fila.dispute_id,
    pagoId: fila.payment_id,
    montoCentavos: Number(fila.amount),
    moneda: fila.currency,
    motivo: fila.reason,
    abiertaEn: fila.opened_at.toISOString(),
    primerEventoId: fila.primer_evento_id,
  }));

  const cancelaciones: RegistroCancelacion[] = resCancelaciones.rows.map(
    (fila) => ({
      suscripcionId: fila.subscription_id,
      documentoCliente: fila.customer_document,
      motivo: fila.reason,
      efectivaEn: fila.effective_at.toISOString(),
      primerEventoId: fila.primer_evento_id,
    }),
  );

  const eventosCuarentena: RegistroEventoCuarentena[] = resCuarentena.rows.map(
    (fila) => ({
      eventoId: fila.id,
      tipo: fila.type,
      creadoEn: fila.created_at.toISOString(),
      estadoProcesamiento: fila.estado_procesamiento,
      notaProcesamiento: fila.nota_procesamiento,
      cargaUtil: {
        id: fila.id,
        api_version: fila.api_version,
        type: fila.type,
        created_at: fila.created_at.toISOString(),
        data: fila.data,
      },
    }),
  );

  return {
    clientes,
    pagos,
    reembolsos,
    disputas,
    cancelaciones,
    eventosCuarentena,
  };
}
