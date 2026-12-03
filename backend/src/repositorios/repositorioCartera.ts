import type { Pool } from "pg";
import { ErrorIntegridadDatos } from "../errores.js";
import type {
  EstadoPago,
  RegistroCancelacion,
  RegistroCliente,
  RegistroDisputa,
  RegistroEventoCuarentena,
  RegistroPago,
  RegistroReembolso,
} from "../dominio/tipos.js";
import { crearCentavosNoNegativos } from "../dominio/valores/dinero.js";
import { crearPeriodo } from "../dominio/valores/periodo.js";

export interface DatosCartera {
  clientes: RegistroCliente[];
  pagos: RegistroPago[];
  reembolsos: RegistroReembolso[];
  disputas: RegistroDisputa[];
  cancelaciones: RegistroCancelacion[];
  eventosCuarentena: RegistroEventoCuarentena[];
}

export interface FilaCliente {
  subscription_id: string;
  documento: string;
  nombre: string;
  plan: string;
  valor_plan_centavos: number;
  fecha_inicio: string;
  dia_cobro: number;
}

export interface FilaPago {
  payment_id: string;
  subscription_id: string;
  customer_document: string;
  type: EstadoPago;
  amount: string | number;
  currency: string;
  billing_period: string;
  failure_code: string | null;
  paid_at: Date | null;
  failed_at: Date | null;
  api_version: string;
  primer_evento_id: string;
}

export interface FilaReembolso {
  refund_id: string;
  payment_id: string;
  amount: string | number;
  currency: string;
  reason: string | null;
  refunded_at: Date | null;
  primer_evento_id: string;
}

export interface FilaDisputa {
  dispute_id: string;
  payment_id: string;
  amount: string | number;
  currency: string;
  reason: string | null;
  opened_at: Date | null;
  primer_evento_id: string;
}

export interface FilaCancelacion {
  subscription_id: string;
  customer_document: string;
  reason: string | null;
  effective_at: Date | null;
  primer_evento_id: string;
}

export interface FilaEventoCuarentena {
  id: string;
  api_version: string;
  type: string;
  created_at: Date | null;
  data: Record<string, unknown>;
  estado_procesamiento: string;
  nota_procesamiento: string | null;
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
    pool.query<FilaCliente>(
      `SELECT subscription_id, documento, nombre, plan, valor_plan_centavos,
              to_char(fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio, dia_cobro
       FROM clientes
       ORDER BY documento ASC`,
    ),
    pool.query<FilaPago>(`SELECT * FROM pagos`),
    pool.query<FilaReembolso>(`SELECT * FROM reembolsos`),
    pool.query<FilaDisputa>(`SELECT * FROM disputas`),
    pool.query<FilaCancelacion>(`SELECT * FROM cancelaciones`),
    pool.query<FilaEventoCuarentena>(
      `SELECT id, api_version, type, created_at, data, estado_procesamiento, nota_procesamiento
       FROM eventos_webhook
       WHERE estado_procesamiento IN ('cuarentena', 'ignorado')`,
    ),
  ]);

  return {
    clientes: resClientes.rows.map(mapearCliente),
    pagos: resPagos.rows.map(mapearPago),
    reembolsos: resReembolsos.rows.map(mapearReembolso),
    disputas: resDisputas.rows.map(mapearDisputa),
    cancelaciones: resCancelaciones.rows.map(mapearCancelacion),
    eventosCuarentena: resCuarentena.rows.map(mapearEventoCuarentena),
  };
}

export function mapearCliente(fila: FilaCliente): RegistroCliente {
  return {
    suscripcionId: fila.subscription_id,
    documento: fila.documento,
    nombre: fila.nombre,
    plan: fila.plan,
    valorPlanCentavos: crearCentavosNoNegativos(
      fila.valor_plan_centavos,
      `cliente ${fila.documento}.valor_plan_centavos`,
    ),
    fechaInicio: fila.fecha_inicio,
    diaCobro: fila.dia_cobro,
  };
}

/**
 * Traduce una fila de `pagos` al dominio.
 *
 * Regla de integridad: un pago aprobado debe tener `paid_at` y uno fallido
 * `failed_at`. Antes se usaba `new Date(0)` como relleno, lo que ubicaba el
 * pago en 1970 y lo hacía pasar cualquier fecha de corte de forma silenciosa.
 * Ahora se falla explícitamente para no producir cartera sobre datos corruptos.
 */
export function mapearPago(fila: FilaPago): RegistroPago {
  const estado = validarEstadoPago(fila);
  const ocurridoEn =
    estado === "payment.succeeded"
      ? exigirFecha(fila.paid_at, `Pago ${fila.payment_id}.paid_at`)
      : exigirFecha(fila.failed_at, `Pago ${fila.payment_id}.failed_at`);

  return {
    pagoId: fila.payment_id,
    suscripcionId: fila.subscription_id,
    documentoCliente: fila.customer_document,
    estado,
    montoCentavos: crearCentavosNoNegativos(
      Number(fila.amount),
      `pago ${fila.payment_id}.amount`,
    ),
    moneda: fila.currency,
    periodoFacturacion: crearPeriodo(
      fila.billing_period,
      `pago ${fila.payment_id}.billing_period`,
    ),
    codigoFallo: fila.failure_code,
    ocurridoEn: ocurridoEn.toISOString(),
    versionApi: fila.api_version,
    primerEventoId: fila.primer_evento_id,
  };
}

export function mapearReembolso(fila: FilaReembolso): RegistroReembolso {
  return {
    reembolsoId: fila.refund_id,
    pagoId: fila.payment_id,
    montoCentavos: crearCentavosNoNegativos(
      Number(fila.amount),
      `reembolso ${fila.refund_id}.amount`,
    ),
    moneda: fila.currency,
    motivo: fila.reason,
    reembolsadoEn: exigirFecha(
      fila.refunded_at,
      `Reembolso ${fila.refund_id}.refunded_at`,
    ).toISOString(),
    primerEventoId: fila.primer_evento_id,
  };
}

export function mapearDisputa(fila: FilaDisputa): RegistroDisputa {
  return {
    disputaId: fila.dispute_id,
    pagoId: fila.payment_id,
    montoCentavos: crearCentavosNoNegativos(
      Number(fila.amount),
      `disputa ${fila.dispute_id}.amount`,
    ),
    moneda: fila.currency,
    motivo: fila.reason,
    abiertaEn: exigirFecha(
      fila.opened_at,
      `Disputa ${fila.dispute_id}.opened_at`,
    ).toISOString(),
    primerEventoId: fila.primer_evento_id,
  };
}

export function mapearCancelacion(
  fila: FilaCancelacion,
): RegistroCancelacion {
  return {
    suscripcionId: fila.subscription_id,
    documentoCliente: fila.customer_document,
    motivo: fila.reason,
    efectivaEn: exigirFecha(
      fila.effective_at,
      `Cancelación ${fila.subscription_id}.effective_at`,
    ).toISOString(),
    primerEventoId: fila.primer_evento_id,
  };
}

export function mapearEventoCuarentena(
  fila: FilaEventoCuarentena,
): RegistroEventoCuarentena {
  const creadoEn = exigirFecha(
    fila.created_at,
    `Evento ${fila.id}.created_at`,
  ).toISOString();

  return {
    eventoId: fila.id,
    tipo: fila.type,
    creadoEn,
    estadoProcesamiento: fila.estado_procesamiento,
    notaProcesamiento: fila.nota_procesamiento,
    cargaUtil: {
      id: fila.id,
      api_version: fila.api_version,
      type: fila.type,
      created_at: creadoEn,
      data: fila.data,
    },
  };
}

function validarEstadoPago(fila: FilaPago): EstadoPago {
  if (fila.type !== "payment.succeeded" && fila.type !== "payment.failed") {
    throw new ErrorIntegridadDatos(
      `Pago ${fila.payment_id}: estado desconocido "${String(fila.type)}".`,
    );
  }
  return fila.type;
}

function exigirFecha(fecha: Date | null, contexto: string): Date {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
    throw new ErrorIntegridadDatos(
      `${contexto}: la fecha es obligatoria y no puede ser nula ni inválida.`,
    );
  }
  return fecha;
}
