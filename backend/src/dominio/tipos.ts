export type VersionApi = "2026-01" | "2024-06" | string;

/** Estructura cruda de notificación enviada por PagoNorte (contrato externo). */
export interface EventoWebhookCrudo {
  id: string;
  api_version: VersionApi;
  type: string;
  created_at: string;
  data: Record<string, unknown>;
}

export interface RegistroCliente {
  suscripcionId: string;
  documento: string;
  nombre: string;
  plan: string;
  valorPlanCentavos: number;
  fechaInicio: string; // AAAA-MM-DD
  diaCobro: number;
}

export type EstadoPago = "payment.succeeded" | "payment.failed";

export interface RegistroPago {
  pagoId: string;
  suscripcionId: string;
  documentoCliente: string;
  estado: EstadoPago;
  montoCentavos: number;
  moneda: string;
  periodoFacturacion: string;
  codigoFallo: string | null;
  ocurridoEn: string; // ISO UTC
  versionApi: string;
  primerEventoId: string;
}

export interface RegistroReembolso {
  reembolsoId: string;
  pagoId: string;
  montoCentavos: number;
  moneda: string;
  motivo: string | null;
  reembolsadoEn: string; // ISO UTC
  primerEventoId: string;
}

export interface RegistroDisputa {
  disputaId: string;
  pagoId: string;
  montoCentavos: number;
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
  montoCentavos: number;
  reembolsadoCentavos: number;
  netoCentavos: number;
  enDisputa: boolean;
  motivoDisputa: string | null;
  codigoFallo: string | null;
  ocurridoEn: string;
  versionApi: string;
}

export interface DetalleEstadoPeriodo {
  periodo: string;
  fechaExigible: string;
  cubierto: boolean;
  motivo: string;
  esperadoCentavos: number;
  aprobadoCentavos: number;
  reembolsadoCentavos: number;
  netoCentavos: number;
  intentos: DetallePagoPeriodo[];
}

export interface ItemCarteraCliente {
  documento: string;
  nombre: string;
  plan: string;
  valorPlanCentavos: number;
  fechaInicio: string;
  diaCobro: number;
  suscripcionId: string;
  estado: EstadoCliente;
  canceladoEn: string | null;
  periodosAdeudados: string[];
  montoAdeudadoCentavos: number;
  motivosMora: string[];
  periodos: DetalleEstadoPeriodo[];
}

export interface ResumenRecaudoPeriodo {
  periodo: string;
  cobradoBrutoCentavos: number;
  reembolsadoCentavos: number;
  recaudoNetoCentavos: number;
  cantidadPagosAprobados: number;
  cantidadReembolsos: number;
  cobradoHuerfanoCentavos: number;
  reembolsadoHuerfanoCentavos: number;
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
  montoCentavos: number | null;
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
    recaudoNetoTotalCentavos: number;
    saldoMoraTotalCentavos: number;
    casosParaRevisar: number;
  };
  clientes: ItemCarteraCliente[];
  recaudoPorPeriodo: ResumenRecaudoPeriodo[];
  casosParaRevisar: CasoRevision[];
}
