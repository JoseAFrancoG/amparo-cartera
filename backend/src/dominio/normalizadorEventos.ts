import type {
  EstadoPago,
  EventoWebhookCrudo,
  VersionApi,
} from "./tipos.js";
import {
  crearCentavosNoNegativos,
  type Centavos,
} from "./valores/dinero.js";
import {
  crearPeriodo,
  esPeriodoValido,
  periodoDesdeFechaBogota,
  type PeriodoFacturacion,
} from "./valores/periodo.js";

export type ResultadoEventoNormalizado =
  | {
      clase: "pago";
      pago: {
        pagoId: string;
        suscripcionId: string;
        documentoCliente: string;
        estado: EstadoPago;
        montoCentavos: Centavos;
        moneda: string;
        periodoFacturacion: PeriodoFacturacion;
        codigoFallo: string | null;
        ocurridoEn: string;
        versionApi: VersionApi;
      };
    }
  | {
      clase: "reembolso";
      reembolso: {
        reembolsoId: string;
        pagoId: string;
        montoCentavos: Centavos;
        moneda: string;
        motivo: string | null;
        reembolsadoEn: string;
      };
    }
  | {
      clase: "disputa";
      disputa: {
        disputaId: string;
        pagoId: string;
        montoCentavos: Centavos;
        moneda: string;
        motivo: string | null;
        abiertaEn: string;
      };
    }
  | {
      clase: "cancelacion";
      cancelacion: {
        suscripcionId: string;
        documentoCliente: string;
        motivo: string | null;
        efectivaEn: string;
      };
    }
  | {
      clase: "cuarentena";
      motivo: string;
    }
  | {
      clase: "tipo_desconocido";
      motivo: string;
    };

/**
 * Convierte montos de distintas versiones de API a centavos enteros sin errores de punto flotante.
 * - 2026-01: entero en centavos (ej. 4990000)
 * - 2024-06: texto decimal en pesos (ej. "49900.00" -> 4990000)
 */
export function convertirMontoACentavos(
  montoCrudo: unknown,
  versionApi: VersionApi,
): Centavos | null {
  if (
    typeof montoCrudo === "number" &&
    Number.isInteger(montoCrudo) &&
    montoCrudo >= 0
  ) {
    return crearCentavosNoNegativos(
      versionApi === "2024-06" ? montoCrudo * 100 : montoCrudo,
      "monto de evento",
    );
  }

  if (typeof montoCrudo === "string") {
    const limpio = montoCrudo.trim();
    const coincidencia = /^(\d+)(?:\.(\d{1,2}))?$/.exec(limpio);
    if (!coincidencia) return null;

    const parteEntera = Number(coincidencia[1]);
    const decimales = (coincidencia[2] ?? "").padEnd(2, "0");
    if (versionApi === "2024-06") {
      return crearCentavosNoNegativos(
        parteEntera * 100 + Number(decimales),
        "monto de evento",
      );
    }
    return crearCentavosNoNegativos(parteEntera, "monto de evento");
  }

  return null;
}

function comoTextoNoVacio(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim().length > 0
    ? valor.trim()
    : null;
}

export function normalizarEventoWebhook(
  evento: EventoWebhookCrudo,
): ResultadoEventoNormalizado {
  switch (evento.type) {
    case "payment.succeeded":
    case "payment.failed":
      return normalizarPago(evento);
    case "payment.refunded":
      return normalizarReembolso(evento);
    case "payment.disputed":
      return normalizarDisputa(evento);
    case "subscription.cancelled":
      return normalizarCancelacion(evento);
    default:
      return {
        clase: "tipo_desconocido",
        motivo: `Tipo de evento no soportado (${evento.type}); registrado para revisión.`,
      };
  }
}

function normalizarPago(evento: EventoWebhookCrudo): ResultadoEventoNormalizado {
  const datos = evento.data ?? {};
  const esExitoso = evento.type === "payment.succeeded";
  const pagoId = comoTextoNoVacio(datos.payment_id);
  const suscripcionId = comoTextoNoVacio(datos.subscription_id);
  const documentoCliente = comoTextoNoVacio(datos.customer_document) ?? "";
  const ocurridoEn = comoTextoNoVacio(
    esExitoso ? datos.paid_at : datos.failed_at,
  );
  const moneda = comoTextoNoVacio(datos.currency) ?? "COP";
  const montoCentavos = convertirMontoACentavos(
    datos.amount,
    evento.api_version,
  );

  if (!pagoId || !suscripcionId || !ocurridoEn || montoCentavos === null) {
    return {
      clase: "cuarentena",
      motivo: `Evento ${evento.type} incompleto: faltan campos obligatorios (payment_id, subscription_id, amount o fecha).`,
    };
  }

  const periodoCrudo = comoTextoNoVacio(datos.billing_period);
  const periodoFacturacion = periodoCrudo
    ? esPeriodoValido(periodoCrudo)
      ? crearPeriodo(periodoCrudo, `billing_period de ${pagoId}`)
      : null
    : periodoDesdeFechaBogota(ocurridoEn);

  if (!periodoFacturacion) {
    return {
      clase: "cuarentena",
      motivo: `Evento ${evento.type} con billing_period inválido (${periodoCrudo ?? "vacío"}).`,
    };
  }

  return {
    clase: "pago",
    pago: {
      pagoId,
      suscripcionId,
      documentoCliente,
      estado: esExitoso ? "payment.succeeded" : "payment.failed",
      montoCentavos,
      moneda,
      periodoFacturacion,
      codigoFallo: esExitoso ? null : comoTextoNoVacio(datos.failure_code),
      ocurridoEn,
      versionApi: evento.api_version,
    },
  };
}

function normalizarReembolso(
  evento: EventoWebhookCrudo,
): ResultadoEventoNormalizado {
  const datos = evento.data ?? {};
  const reembolsoId = comoTextoNoVacio(datos.refund_id);
  const pagoId = comoTextoNoVacio(datos.payment_id);
  const reembolsadoEn = comoTextoNoVacio(datos.refunded_at);
  const moneda = comoTextoNoVacio(datos.currency) ?? "COP";
  const montoCentavos = convertirMontoACentavos(
    datos.amount,
    evento.api_version,
  );

  if (!reembolsoId || !pagoId || !reembolsadoEn || montoCentavos === null) {
    return {
      clase: "cuarentena",
      motivo: "Evento payment.refunded incompleto.",
    };
  }

  return {
    clase: "reembolso",
    reembolso: {
      reembolsoId,
      pagoId,
      montoCentavos,
      moneda,
      motivo: comoTextoNoVacio(datos.reason),
      reembolsadoEn,
    },
  };
}

function normalizarDisputa(
  evento: EventoWebhookCrudo,
): ResultadoEventoNormalizado {
  const datos = evento.data ?? {};
  const disputaId = comoTextoNoVacio(datos.dispute_id);
  const pagoId = comoTextoNoVacio(datos.payment_id);
  const abiertaEn = comoTextoNoVacio(datos.opened_at) ?? evento.created_at;
  const moneda = comoTextoNoVacio(datos.currency) ?? "COP";
  const montoCentavos = convertirMontoACentavos(
    datos.amount,
    evento.api_version,
  );

  if (!disputaId || !pagoId || montoCentavos === null) {
    return {
      clase: "cuarentena",
      motivo: "Evento payment.disputed incompleto.",
    };
  }

  return {
    clase: "disputa",
    disputa: {
      disputaId,
      pagoId,
      montoCentavos,
      moneda,
      motivo: comoTextoNoVacio(datos.reason),
      abiertaEn,
    },
  };
}

function normalizarCancelacion(
  evento: EventoWebhookCrudo,
): ResultadoEventoNormalizado {
  const datos = evento.data ?? {};
  const suscripcionId = comoTextoNoVacio(datos.subscription_id);
  const efectivaEn = comoTextoNoVacio(datos.effective_at);
  const documentoCliente = comoTextoNoVacio(datos.customer_document) ?? "";

  if (!suscripcionId || !efectivaEn) {
    return {
      clase: "cuarentena",
      motivo: "Evento subscription.cancelled incompleto.",
    };
  }

  return {
    clase: "cancelacion",
    cancelacion: {
      suscripcionId,
      documentoCliente,
      motivo: comoTextoNoVacio(datos.reason),
      efectivaEn,
    },
  };
}
