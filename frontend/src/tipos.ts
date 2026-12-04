export type EstadoCliente = "AL_DIA" | "EN_MORA" | "CANCELADO";
export type EstadoPago = "payment.succeeded" | "payment.failed";
export type OpcionFiltro = "TODOS" | EstadoCliente;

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
