import {
  convertirAFechaBogota,
  obtenerPeriodosExigibles,
} from "../fechas.js";
import type {
  CasoRevision,
  DetalleEstadoPeriodo,
  DetallePagoPeriodo,
  EstadoCliente,
  ItemCarteraCliente,
  RegistroCliente,
  RegistroPago,
} from "../tipos.js";
import {
  detectarAnomaliasPeriodo,
  detectarAnomaliasSuscripcion,
} from "./anomalias.js";
import { resolverCoberturaPeriodo } from "./cobertura.js";
import type { ContextoCalculo } from "./contexto.js";
import { sumar } from "./utilidades.js";

export function evaluarCliente(
  cliente: RegistroCliente,
  contexto: ContextoCalculo,
): { item: ItemCarteraCliente; casos: CasoRevision[] } {
  const cancelacion =
    contexto.cancelacionPorSuscripcion.get(cliente.suscripcionId) ?? null;
  const fechaCancelacion = cancelacion
    ? convertirAFechaBogota(cancelacion.efectivaEn)
    : null;

  const periodosExigibles = obtenerPeriodosExigibles(
    cliente.fechaInicio,
    cliente.diaCobro,
    contexto.fechaCorte,
    fechaCancelacion,
  );
  const pagosSuscripcion = [
    ...(contexto.pagosPorSuscripcion.get(cliente.suscripcionId) ?? []),
  ].sort((a, b) => a.ocurridoEn.localeCompare(b.ocurridoEn));

  const casos = detectarAnomaliasSuscripcion({
    cliente,
    pagosSuscripcion,
    periodosExigibles,
    cancelacion,
    fechaCancelacion,
  });

  const detallePeriodos: DetalleEstadoPeriodo[] = [];
  const periodosAdeudados: string[] = [];
  const motivosMora: string[] = [];
  let montoAdeudadoCentavos = 0;

  for (const { periodo, fechaExigible } of periodosExigibles) {
    const pagosPeriodo = pagosSuscripcion.filter(
      (pago) => pago.periodoFacturacion === periodo,
    );
    const { detalle, adeudadoCentavos, casosPeriodo } = evaluarPeriodo(
      cliente,
      periodo,
      fechaExigible,
      pagosPeriodo,
      contexto,
    );

    detallePeriodos.push(detalle);
    casos.push(...casosPeriodo);

    if (!detalle.cubierto) {
      periodosAdeudados.push(periodo);
      montoAdeudadoCentavos += adeudadoCentavos;
      motivosMora.push(`${periodo}: ${detalle.motivo}`);
    }
  }

  const estado: EstadoCliente = cancelacion
    ? "CANCELADO"
    : periodosAdeudados.length > 0
      ? "EN_MORA"
      : "AL_DIA";

  return {
    item: {
      documento: cliente.documento,
      nombre: cliente.nombre,
      plan: cliente.plan,
      valorPlanCentavos: cliente.valorPlanCentavos,
      fechaInicio: cliente.fechaInicio,
      diaCobro: cliente.diaCobro,
      suscripcionId: cliente.suscripcionId,
      estado,
      canceladoEn: cancelacion?.efectivaEn ?? null,
      periodosAdeudados,
      montoAdeudadoCentavos,
      motivosMora,
      periodos: detallePeriodos,
    },
    casos,
  };
}

function evaluarPeriodo(
  cliente: RegistroCliente,
  periodo: string,
  fechaExigible: string,
  pagosPeriodo: RegistroPago[],
  contexto: ContextoCalculo,
): {
  detalle: DetalleEstadoPeriodo;
  adeudadoCentavos: number;
  casosPeriodo: CasoRevision[];
} {
  const intentos: DetallePagoPeriodo[] = pagosPeriodo.map((pago) => {
    const reembolsadoCentavos = sumar(
      contexto.reembolsosPorPago.get(pago.pagoId) ?? [],
      (reembolso) => reembolso.montoCentavos,
    );
    const disputas = contexto.disputasPorPago.get(pago.pagoId) ?? [];
    const netoCentavos =
      pago.estado === "payment.succeeded"
        ? Math.max(0, pago.montoCentavos - reembolsadoCentavos)
        : 0;

    return {
      pagoId: pago.pagoId,
      estado: pago.estado,
      montoCentavos: pago.montoCentavos,
      reembolsadoCentavos,
      netoCentavos,
      enDisputa: disputas.length > 0,
      motivoDisputa: disputas[0]?.motivo ?? null,
      codigoFallo: pago.codigoFallo,
      ocurridoEn: pago.ocurridoEn,
      versionApi: pago.versionApi,
    };
  });

  const exitosos = intentos.filter(
    (intento) => intento.estado === "payment.succeeded",
  );
  const elegibles = exitosos.filter(
    (intento) =>
      !intento.enDisputa &&
      intento.reembolsadoCentavos < intento.montoCentavos,
  );
  const montoElegibleCentavos = sumar(
    elegibles,
    (intento) => intento.montoCentavos,
  );
  const totalAprobadoCentavos = sumar(
    exitosos,
    (intento) => intento.montoCentavos,
  );
  const totalReembolsadoCentavos = sumar(
    exitosos,
    (intento) => intento.reembolsadoCentavos,
  );
  const totalNetoCentavos = sumar(
    exitosos,
    (intento) => intento.netoCentavos,
  );

  const casosPeriodo = detectarAnomaliasPeriodo({
    cliente,
    periodo,
    exitosos,
    elegibles,
    montoElegibleCentavos,
    totalNetoCentavos,
  });

  const cobertura = resolverCoberturaPeriodo({
    valorPlanCentavos: cliente.valorPlanCentavos,
    intentos,
    exitosos,
    montoElegibleCentavos,
    totalReembolsadoCentavos,
  });

  return {
    detalle: {
      periodo,
      fechaExigible,
      cubierto: cobertura.cubierto,
      motivo: cobertura.motivo,
      esperadoCentavos: cliente.valorPlanCentavos,
      aprobadoCentavos: totalAprobadoCentavos,
      reembolsadoCentavos: totalReembolsadoCentavos,
      netoCentavos: totalNetoCentavos,
      intentos,
    },
    adeudadoCentavos: cobertura.adeudadoCentavos,
    casosPeriodo,
  };
}
