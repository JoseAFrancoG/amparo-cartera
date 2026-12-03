import {
  convertirAFechaBogota,
  convertirAPeriodoBogota,
  normalizarDigitosDocumento,
} from "../fechas.js";
import type {
  CasoRevision,
  DetallePagoPeriodo,
  RegistroCancelacion,
  RegistroCliente,
  RegistroEventoCuarentena,
  RegistroPago,
} from "../tipos.js";
import { formatearPesosCop, traducirMotivoPasarela } from "./utilidades.js";

export interface ContextoAnomaliasSuscripcion {
  cliente: RegistroCliente;
  pagosSuscripcion: RegistroPago[];
  periodosExigibles: Array<{ periodo: string; fechaExigible: string }>;
  cancelacion: RegistroCancelacion | null;
  fechaCancelacion: string | null;
}

export interface ContextoAnomaliaPeriodo {
  cliente: RegistroCliente;
  periodo: string;
  exitosos: DetallePagoPeriodo[];
  elegibles: DetallePagoPeriodo[];
  montoElegibleCentavos: number;
  totalNetoCentavos: number;
}

type DetectorSuscripcion = (
  contexto: ContextoAnomaliasSuscripcion,
) => CasoRevision[];

type DetectorPeriodo = (contexto: ContextoAnomaliaPeriodo) => CasoRevision[];

/** Detectores independientes que se combinan (Composite). */
const detectoresSuscripcion: DetectorSuscripcion[] = [
  detectarFormatoDocumento,
  detectarSinEventos,
  detectarCobroPostCancelacion,
];

const detectoresPeriodo: DetectorPeriodo[] = [
  detectarDobleCobro,
  detectarReembolsosParciales,
  detectarPagosEnDisputa,
  detectarPagoInsuficiente,
];

export function detectarAnomaliasSuscripcion(
  contexto: ContextoAnomaliasSuscripcion,
): CasoRevision[] {
  return detectoresSuscripcion.flatMap((detectar) => detectar(contexto));
}

export function detectarAnomaliasPeriodo(
  contexto: ContextoAnomaliaPeriodo,
): CasoRevision[] {
  return detectoresPeriodo.flatMap((detectar) => detectar(contexto));
}

export function mapearCuarentena(
  eventos: RegistroEventoCuarentena[],
): CasoRevision[] {
  return eventos.map((evento) => ({
    id: `cuarentena-${evento.eventoId}`,
    categoria: "Evento malformado",
    severidad: "baja",
    titulo: `Evento incompleto recibido (${evento.tipo} / ${evento.eventoId})`,
    descripcion:
      evento.notaProcesamiento ??
      "El evento no incluyó identificadores suficientes para asociarlo a un cliente.",
    nombreCliente: null,
    documentoCliente: null,
    suscripcionId: null,
    periodo: convertirAPeriodoBogota(evento.creadoEn),
    montoCentavos: null,
    accionSugerida:
      "Reportar incidencia de formato al soporte técnico de PagoNorte.",
  }));
}

function detectarFormatoDocumento(
  contexto: ContextoAnomaliasSuscripcion,
): CasoRevision[] {
  const { cliente, pagosSuscripcion } = contexto;

  const variacionesDoc = [
    ...new Set(
      pagosSuscripcion
        .map((pago) => pago.documentoCliente)
        .filter((documento) => documento && documento !== cliente.documento),
    ),
  ];

  if (variacionesDoc.length === 0) return [];

  const mismosDigitos = variacionesDoc.every(
    (documento) =>
      normalizarDigitosDocumento(documento) ===
      normalizarDigitosDocumento(cliente.documento),
  );

  return [
    {
      id: `formato-doc-${cliente.suscripcionId}`,
      categoria: "Calidad de datos",
      severidad: mismosDigitos ? "baja" : "media",
      titulo: `Formato de documento distinto al catálogo (${cliente.nombre})`,
      descripcion: `En eventos de PagoNorte llegó como ${variacionesDoc.join(", ")} frente a ${cliente.documento} en clientes.csv.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo: null,
      montoCentavos: null,
      accionSugerida: mismosDigitos
        ? "Se asoció por suscripción; normalizar entrada de documento en el formulario."
        : "Verificar identidad del pagador contra el titular de la suscripción.",
    },
  ];
}

function detectarSinEventos(
  contexto: ContextoAnomaliasSuscripcion,
): CasoRevision[] {
  const { cliente, pagosSuscripcion, periodosExigibles, cancelacion } =
    contexto;

  if (
    periodosExigibles.length === 0 ||
    pagosSuscripcion.length > 0 ||
    cancelacion
  ) {
    return [];
  }

  return [
    {
      id: `sin-eventos-${cliente.suscripcionId}`,
      categoria: "Sin cobros",
      severidad: "alta",
      titulo: `Suscripción sin ningún evento de cobro (${cliente.nombre})`,
      descripcion: `Tiene ${periodosExigibles.length} periodo(s) exigible(s) desde ${cliente.fechaInicio} y 0 intentos registrados en PagoNorte.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo: periodosExigibles.map((periodo) => periodo.periodo).join(", "),
      montoCentavos: periodosExigibles.length * cliente.valorPlanCentavos,
      accionSugerida:
        "Verificar si la suscripción quedó activa en PagoNorte o si falló la programación de cobros.",
    },
  ];
}

function detectarCobroPostCancelacion(
  contexto: ContextoAnomaliasSuscripcion,
): CasoRevision[] {
  const { cliente, pagosSuscripcion, cancelacion, fechaCancelacion } =
    contexto;

  if (!cancelacion || !fechaCancelacion) return [];

  const casos: CasoRevision[] = [];

  for (const pago of pagosSuscripcion) {
    if (
      pago.estado === "payment.succeeded" &&
      pago.ocurridoEn > cancelacion.efectivaEn
    ) {
      casos.push({
        id: `post-cancelacion-${pago.pagoId}`,
        categoria: "Cobro post-cancelación",
        severidad: "alta",
        titulo: `Cobro aprobado después de cancelación (${cliente.nombre})`,
        descripcion: `La suscripción se canceló con vigencia ${fechaCancelacion} (${cancelacion.efectivaEn}), pero se cobró ${pago.periodoFacturacion} el ${convertirAFechaBogota(pago.ocurridoEn)}.`,
        nombreCliente: cliente.nombre,
        documentoCliente: cliente.documento,
        suscripcionId: cliente.suscripcionId,
        periodo: pago.periodoFacturacion,
        montoCentavos: pago.montoCentavos,
        accionSugerida:
          "Confirmar con el cliente y gestionar reembolso si el cobro no correspondía.",
      });
    }
  }

  return casos;
}

function detectarDobleCobro(
  contexto: ContextoAnomaliaPeriodo,
): CasoRevision[] {
  const { cliente, periodo, elegibles, totalNetoCentavos } = contexto;

  if (elegibles.length <= 1) return [];

  return [
    {
      id: `doble-cobro-${cliente.suscripcionId}-${periodo}`,
      categoria: "Doble cobro",
      severidad: "alta",
      titulo: `Doble cobro aprobado en ${periodo} (${cliente.nombre})`,
      descripcion: `Se registraron ${elegibles.length} pagos aprobados distintos (${elegibles.map((intento) => intento.pagoId).join(", ")}) para el mismo periodo.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo,
      montoCentavos: totalNetoCentavos - cliente.valorPlanCentavos,
      accionSugerida:
        "Revisar cobro duplicado y tramitar reembolso del excedente al cliente.",
    },
  ];
}

function detectarReembolsosParciales(
  contexto: ContextoAnomaliaPeriodo,
): CasoRevision[] {
  const { cliente, periodo, elegibles } = contexto;

  return elegibles
    .filter(
      (intento) =>
        intento.reembolsadoCentavos > 0 &&
        intento.reembolsadoCentavos < intento.montoCentavos,
    )
    .map((intento) => ({
      id: `reembolso-parcial-${intento.pagoId}`,
      categoria: "Reembolso parcial",
      severidad: "media",
      titulo: `Reembolso parcial en ${periodo} (${cliente.nombre})`,
      descripcion: `Pago ${intento.pagoId} de ${formatearPesosCop(intento.montoCentavos)} tuvo devolución parcial de ${formatearPesosCop(intento.reembolsadoCentavos)}. Periodo sigue cubierto según regla vigente.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo,
      montoCentavos: intento.reembolsadoCentavos,
      accionSugerida:
        "Confirmar con cartera si el acuerdo comercial mantiene la cobertura del periodo.",
    }));
}

function detectarPagosEnDisputa(
  contexto: ContextoAnomaliaPeriodo,
): CasoRevision[] {
  const { cliente, periodo, exitosos } = contexto;

  return exitosos
    .filter((intento) => intento.enDisputa)
    .map((intento) => ({
      id: `disputa-${intento.pagoId}`,
      categoria: "Pago en disputa",
      severidad: "alta",
      titulo: `Pago en disputa en ${periodo} (${cliente.nombre})`,
      descripcion: `El pago ${intento.pagoId} tiene disputa abierta (${traducirMotivoPasarela(intento.motivoDisputa)}). Se marca el periodo en mora preventivamente.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo,
      montoCentavos: intento.montoCentavos,
      accionSugerida:
        "Enviar soportes del servicio a PagoNorte o contactar al titular por cargo no reconocido.",
    }));
}

function detectarPagoInsuficiente(
  contexto: ContextoAnomaliaPeriodo,
): CasoRevision[] {
  const { cliente, periodo, montoElegibleCentavos } = contexto;

  if (
    montoElegibleCentavos <= 0 ||
    montoElegibleCentavos >= cliente.valorPlanCentavos
  ) {
    return [];
  }

  const faltante = cliente.valorPlanCentavos - montoElegibleCentavos;

  return [
    {
      id: `pago-insuficiente-${cliente.suscripcionId}-${periodo}`,
      categoria: "Pago insuficiente",
      severidad: "alta",
      titulo: `Pago inferior al valor del plan en ${periodo} (${cliente.nombre})`,
      descripcion: `Pagó ${formatearPesosCop(montoElegibleCentavos)} frente a un plan de ${formatearPesosCop(cliente.valorPlanCentavos)} (faltante ${formatearPesosCop(faltante)}). Marcado en mora.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo,
      montoCentavos: faltante,
      accionSugerida:
        "Cobrar saldo pendiente o validar si hubo cambio de tarifa no actualizado en clientes.",
    },
  ];
}
