import type { Centavos } from "./valores/dinero.js";
import type { PeriodoFacturacion } from "./valores/periodo.js";

/**
 * Versiones de API conocidas. El contrato de PagoNorte puede enviar otras;
 * en ese caso se conserva el texto original y se aplica la semántica de
 * `2026-01` (monto entero en centavos).
 */
export type VersionApi = "2026-01" | "2024-06" | (string & {});

/** Estructura cruda de notificación enviada por PagoNorte (contrato externo). */
export interface EventoWebhookCrudo {
  id: string;
  api_version: VersionApi;
  type: string;
  created_at: string;
  data?: Record<string, unknown> | null;
}

export interface RegistroCliente {
  suscripcionId: string;
  documento: string;
  nombre: string;
  plan: string;
  valorPlanCentavos: Centavos;
  fechaInicio: string; // AAAA-MM-DD
  diaCobro: number;
}

export type EstadoPago = "payment.succeeded" | "payment.failed";

export interface RegistroPago {
  pagoId: string;
  suscripcionId: string;
  documentoCliente: string;
  estado: EstadoPago;
  montoCentavos: Centavos;
  moneda: string;
  periodoFacturacion: PeriodoFacturacion;
  codigoFallo: string | null;
  ocurridoEn: string; // ISO UTC
  versionApi: VersionApi;
  primerEventoId: string;
}

export interface RegistroReembolso {
  reembolsoId: string;
  pagoId: string;
  montoCentavos: Centavos;
  moneda: string;
  motivo: string | null;
  reembolsadoEn: string; // ISO UTC
  primerEventoId: string;
}

export interface RegistroDisputa {
  disputaId: string;
  pagoId: string;
  montoCentavos: Centavos;
  moneda: string;
  motivo: string | null;
  abiertaEn: string; // ISO UTC
  primerEventoId: string;
}

export interface RegistroCancelacion {
  suscripcionId: string;
  documentoCliente: string;
  motivo: string | null;
  efectivaEn: string; // ISO UTC
  primerEventoId: string;
}

export interface RegistroEventoCuarentena {
  eventoId: string;
  tipo: string;
  creadoEn: string;
  estadoProcesamiento: string;
  notaProcesamiento: string | null;
  cargaUtil: EventoWebhookCrudo;
}

export type EstadoCliente = "AL_DIA" | "EN_MORA" | "CANCELADO";

export interface DetallePagoPeriodo {
  pagoId: string;
  estado: EstadoPago;
  montoCentavos: Centavos;
  reembolsadoCentavos: Centavos;
  netoCentavos: Centavos;
  enDisputa: boolean;
  motivoDisputa: string | null;
  codigoFallo: string | null;
  ocurridoEn: string;
  versionApi: VersionApi;
}

export interface DetalleEstadoPeriodo {
  periodo: PeriodoFacturacion;
  fechaExigible: string;
  cubierto: boolean;
  motivo: string;
  esperadoCentavos: Centavos;
  aprobadoCentavos: Centavos;
  reembolsadoCentavos: Centavos;
  netoCentavos: Centavos;
  intentos: DetallePagoPeriodo[];
}

export interface ItemCarteraCliente {
  documento: string;
  nombre: string;
  plan: string;
  valorPlanCentavos: Centavos;
  fechaInicio: string;
  diaCobro: number;
  suscripcionId: string;
  estado: EstadoCliente;
  canceladoEn: string | null;
  periodosAdeudados: PeriodoFacturacion[];
  montoAdeudadoCentavos: Centavos;
  motivosMora: string[];
  periodos: DetalleEstadoPeriodo[];
}

export interface ResumenRecaudoPeriodo {
  periodo: PeriodoFacturacion;
  cobradoBrutoCentavos: Centavos;
  reembolsadoCentavos: Centavos;
  recaudoNetoCentavos: Centavos;
  cantidadPagosAprobados: number;
  cantidadReembolsos: number;
  cobradoHuerfanoCentavos: Centavos;
  reembolsadoHuerfanoCentavos: Centavos;
}

export type SeveridadRevision = "alta" | "media" | "baja";

export interface CasoRevision {
  id: string;
  categoria: string;
  severidad: SeveridadRevision;
  titulo: string;
  descripcion: string;
  nombreCliente: string | null;
  documentoCliente: string | null;
  suscripcionId: string | null;
  periodo: string | null;
  montoCentavos: Centavos | null;
  accionSugerida: string;
}

export interface ReporteCartera {
  fechaCorte: string;
  zonaHoraria: string;
  totales: {
    clientes: number;
    alDia: number;
    enMora: number;
    cancelados: number;
    recaudoNetoTotalCentavos: Centavos;
    saldoMoraTotalCentavos: Centavos;
    casosParaRevisar: number;
  };
  clientes: ItemCarteraCliente[];
  recaudoPorPeriodo: ResumenRecaudoPeriodo[];
  casosParaRevisar: CasoRevision[];
}
