import {
  convertirAFechaBogota,
  convertirAPeriodoBogota,
  normalizarDigitosDocumento,
  obtenerPeriodosExigibles,
} from "./fechas.js";
import type {
  CasoRevision,
  DetalleEstadoPeriodo,
  DetallePagoPeriodo,
  EstadoCliente,
  ItemCarteraCliente,
  RegistroCancelacion,
  RegistroCliente,
  RegistroDisputa,
  RegistroEventoCuarentena,
  RegistroPago,
  RegistroReembolso,
  ReporteCartera,
  ResumenRecaudoPeriodo,
} from "./tipos.js";

export interface EntradaCartera {
  clientes: RegistroCliente[];
  pagos: RegistroPago[];
  reembolsos: RegistroReembolso[];
  disputas: RegistroDisputa[];
  cancelaciones: RegistroCancelacion[];
  eventosCuarentena: RegistroEventoCuarentena[];
  fechaCorte: string; // AAAA-MM-DD en America/Bogota
}

interface ContextoCalculo {
  fechaCorte: string;
  clientePorSuscripcion: Map<string, RegistroCliente>;
  pagoPorId: Map<string, RegistroPago>;
  pagosPorSuscripcion: Map<string, RegistroPago[]>;
  reembolsosPorPago: Map<string, RegistroReembolso[]>;
  disputasPorPago: Map<string, RegistroDisputa[]>;
  cancelacionPorSuscripcion: Map<string, RegistroCancelacion>;
}

const ETIQUETAS_MOTIVO_PASARELA: Record<string, string> = {
  insufficient_funds: "fondos insuficientes",
  card_declined: "tarjeta rechazada",
  card_expired: "tarjeta vencida",
  unrecognized_charge: "cargo no reconocido",
  customer_request: "solicitud del cliente",
  service_complaint: "queja del servicio",
  duplicate: "cobro duplicado",
  rejected: "rechazado",
};

const ORDEN_SEVERIDAD = { alta: 0, media: 1, baja: 2 } as const;

/**
 * Calcula el estado de cartera de cada cliente, el recaudo neto por periodo
 * y los casos para revisar hasta la fecha de corte indicada.
 */
export function calcularCartera(entrada: EntradaCartera): ReporteCartera {
  const { fechaCorte } = entrada;
  const hastaCorte = (iso: string) => convertirAFechaBogota(iso) <= fechaCorte;

  const pagosActivos = entrada.pagos.filter((p) => hastaCorte(p.ocurridoEn));
  const reembolsosActivos = entrada.reembolsos.filter((r) =>
    hastaCorte(r.reembolsadoEn),
  );
  const disputasActivas = entrada.disputas.filter((d) =>
    hastaCorte(d.abiertaEn),
  );
  const cancelacionesActivas = entrada.cancelaciones.filter((c) =>
    hastaCorte(c.efectivaEn),
  );
  const cuarentenaActiva = entrada.eventosCuarentena.filter((e) =>
    hastaCorte(e.creadoEn),
  );

  const contexto: ContextoCalculo = {
    fechaCorte,
    clientePorSuscripcion: new Map(
      entrada.clientes.map((c) => [c.suscripcionId, c]),
    ),
    pagoPorId: new Map(pagosActivos.map((p) => [p.pagoId, p])),
    pagosPorSuscripcion: agruparPor(pagosActivos, (p) => p.suscripcionId),
    reembolsosPorPago: agruparPor(reembolsosActivos, (r) => r.pagoId),
    disputasPorPago: agruparPor(disputasActivas, (d) => d.pagoId),
    cancelacionPorSuscripcion: new Map(
      cancelacionesActivas.map((c) => [c.suscripcionId, c]),
    ),
  };

  const clientes: ItemCarteraCliente[] = [];
  const casosParaRevisar: CasoRevision[] = [];

  for (const cliente of entrada.clientes) {
    const evaluacion = evaluarCliente(cliente, contexto);
    clientes.push(evaluacion.item);
    casosParaRevisar.push(...evaluacion.casos);
  }

  const { recaudoPorPeriodo, casosHuerfanos } = calcularRecaudoPorPeriodo(
    pagosActivos,
    reembolsosActivos,
    contexto,
  );
  casosParaRevisar.push(...casosHuerfanos, ...mapearCuarentena(cuarentenaActiva));
  casosParaRevisar.sort(
    (a, b) => ORDEN_SEVERIDAD[a.severidad] - ORDEN_SEVERIDAD[b.severidad],
  );

  return {
    fechaCorte,
    zonaHoraria: "America/Bogota",
    totales: {
      clientes: clientes.length,
      alDia: clientes.filter((c) => c.estado === "AL_DIA").length,
      enMora: clientes.filter((c) => c.estado === "EN_MORA").length,
      cancelados: clientes.filter((c) => c.estado === "CANCELADO").length,
      recaudoNetoTotalCentavos: sumar(
        recaudoPorPeriodo,
        (r) => r.recaudoNetoCentavos,
      ),
      saldoMoraTotalCentavos: sumar(
        clientes.filter((c) => c.estado === "EN_MORA"),
        (c) => c.montoAdeudadoCentavos,
      ),
      casosParaRevisar: casosParaRevisar.length,
    },
    clientes,
    recaudoPorPeriodo,
    casosParaRevisar,
  };
}

function evaluarCliente(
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

  const casos = detectarAnomaliasSuscripcion(
    cliente,
    pagosSuscripcion,
    periodosExigibles,
    cancelacion,
    fechaCancelacion,
  );

  const detallePeriodos: DetalleEstadoPeriodo[] = [];
  const periodosAdeudados: string[] = [];
  const motivosMora: string[] = [];
  let montoAdeudadoCentavos = 0;

  for (const { periodo, fechaExigible } of periodosExigibles) {
    const pagosPeriodo = pagosSuscripcion.filter(
      (p) => p.periodoFacturacion === periodo,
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
      (r) => r.montoCentavos,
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

  const exitosos = intentos.filter((i) => i.estado === "payment.succeeded");
  const elegibles = exitosos.filter(
    (i) => !i.enDisputa && i.reembolsadoCentavos < i.montoCentavos,
  );
  const montoElegibleCentavos = sumar(elegibles, (i) => i.montoCentavos);
  const totalAprobadoCentavos = sumar(exitosos, (i) => i.montoCentavos);
  const totalReembolsadoCentavos = sumar(
    exitosos,
    (i) => i.reembolsadoCentavos,
  );
  const totalNetoCentavos = sumar(exitosos, (i) => i.netoCentavos);

  const casosPeriodo = detectarAnomaliasPeriodo(
    cliente,
    periodo,
    exitosos,
    elegibles,
    montoElegibleCentavos,
    totalNetoCentavos,
  );

  const cobertura = resolverCoberturaPeriodo(
    cliente.valorPlanCentavos,
    intentos,
    exitosos,
    montoElegibleCentavos,
    totalReembolsadoCentavos,
  );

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

function resolverCoberturaPeriodo(
  valorPlanCentavos: number,
  intentos: DetallePagoPeriodo[],
  exitosos: DetallePagoPeriodo[],
  montoElegibleCentavos: number,
  totalReembolsadoCentavos: number,
): { cubierto: boolean; motivo: string; adeudadoCentavos: number } {
  if (montoElegibleCentavos >= valorPlanCentavos) {
    return {
      cubierto: true,
      motivo:
        totalReembolsadoCentavos > 0
          ? "Cubierto (con reembolso parcial)"
          : "Pago aprobado",
      adeudadoCentavos: 0,
    };
  }

  if (montoElegibleCentavos > 0) {
    return {
      cubierto: false,
      motivo: `Pago insuficiente (${formatearPesosCop(montoElegibleCentavos)} de ${formatearPesosCop(valorPlanCentavos)})`,
      adeudadoCentavos: valorPlanCentavos - montoElegibleCentavos,
    };
  }

  const conDisputa = exitosos.find((i) => i.enDisputa);
  if (conDisputa) {
    return {
      cubierto: false,
      motivo: `Pago en disputa preventiva (${traducirMotivoPasarela(conDisputa.motivoDisputa)})`,
      adeudadoCentavos: valorPlanCentavos,
    };
  }

  if (exitosos.some((i) => i.reembolsadoCentavos >= i.montoCentavos)) {
    return {
      cubierto: false,
      motivo: "Pago devuelto completamente",
      adeudadoCentavos: valorPlanCentavos,
    };
  }

  const fallidos = intentos.filter((i) => i.estado === "payment.failed");
  if (fallidos.length > 0) {
    const motivos = [
      ...new Set(
        fallidos.map((i) => traducirMotivoPasarela(i.codigoFallo ?? "rejected")),
      ),
    ];
    return {
      cubierto: false,
      motivo: `Cobro rechazado (${motivos.join(", ")})`,
      adeudadoCentavos: valorPlanCentavos,
    };
  }

  return {
    cubierto: false,
    motivo: "Sin intentos de cobro registrados",
    adeudadoCentavos: valorPlanCentavos,
  };
}

function detectarAnomaliasSuscripcion(
  cliente: RegistroCliente,
  pagosSuscripcion: RegistroPago[],
  periodosExigibles: Array<{ periodo: string; fechaExigible: string }>,
  cancelacion: RegistroCancelacion | null,
  fechaCancelacion: string | null,
): CasoRevision[] {
  const casos: CasoRevision[] = [];

  const variacionesDoc = [
    ...new Set(
      pagosSuscripcion
        .map((p) => p.documentoCliente)
        .filter((doc) => doc && doc !== cliente.documento),
    ),
  ];

  if (variacionesDoc.length > 0) {
    const mismosDigitos = variacionesDoc.every(
      (doc) =>
        normalizarDigitosDocumento(doc) ===
        normalizarDigitosDocumento(cliente.documento),
    );
    casos.push({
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
    });
  }

  if (
    periodosExigibles.length > 0 &&
    pagosSuscripcion.length === 0 &&
    !cancelacion
  ) {
    casos.push({
      id: `sin-eventos-${cliente.suscripcionId}`,
      categoria: "Sin cobros",
      severidad: "alta",
      titulo: `Suscripción sin ningún evento de cobro (${cliente.nombre})`,
      descripcion: `Tiene ${periodosExigibles.length} periodo(s) exigible(s) desde ${cliente.fechaInicio} y 0 intentos registrados en PagoNorte.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo: periodosExigibles.map((p) => p.periodo).join(", "),
      montoCentavos: periodosExigibles.length * cliente.valorPlanCentavos,
      accionSugerida:
        "Verificar si la suscripción quedó activa en PagoNorte o si falló la programación de cobros.",
    });
  }

  if (cancelacion && fechaCancelacion) {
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
  }

  return casos;
}

function detectarAnomaliasPeriodo(
  cliente: RegistroCliente,
  periodo: string,
  exitosos: DetallePagoPeriodo[],
  elegibles: DetallePagoPeriodo[],
  montoElegibleCentavos: number,
  totalNetoCentavos: number,
): CasoRevision[] {
  const casos: CasoRevision[] = [];

  if (elegibles.length > 1) {
    casos.push({
      id: `doble-cobro-${cliente.suscripcionId}-${periodo}`,
      categoria: "Doble cobro",
      severidad: "alta",
      titulo: `Doble cobro aprobado en ${periodo} (${cliente.nombre})`,
      descripcion: `Se registraron ${elegibles.length} pagos aprobados distintos (${elegibles.map((a) => a.pagoId).join(", ")}) para el mismo periodo.`,
      nombreCliente: cliente.nombre,
      documentoCliente: cliente.documento,
      suscripcionId: cliente.suscripcionId,
      periodo,
      montoCentavos: totalNetoCentavos - cliente.valorPlanCentavos,
      accionSugerida:
        "Revisar cobro duplicado y tramitar reembolso del excedente al cliente.",
    });
  }

  for (const intento of elegibles) {
    if (
      intento.reembolsadoCentavos > 0 &&
      intento.reembolsadoCentavos < intento.montoCentavos
    ) {
      casos.push({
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
      });
    }
  }

  for (const intento of exitosos.filter((i) => i.enDisputa)) {
    casos.push({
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
    });
  }

  if (
    montoElegibleCentavos > 0 &&
    montoElegibleCentavos < cliente.valorPlanCentavos
  ) {
    const faltante = cliente.valorPlanCentavos - montoElegibleCentavos;
    casos.push({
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
    });
  }

  return casos;
}

function calcularRecaudoPorPeriodo(
  pagosActivos: RegistroPago[],
  reembolsosActivos: RegistroReembolso[],
  contexto: ContextoCalculo,
): {
  recaudoPorPeriodo: ResumenRecaudoPeriodo[];
  casosHuerfanos: CasoRevision[];
} {
  const mapa = new Map<string, ResumenRecaudoPeriodo>();
  const casosHuerfanos: CasoRevision[] = [];

  const obtenerResumen = (periodo: string): ResumenRecaudoPeriodo => {
    let resumen = mapa.get(periodo);
    if (!resumen) {
      resumen = {
        periodo,
        cobradoBrutoCentavos: 0,
        reembolsadoCentavos: 0,
        recaudoNetoCentavos: 0,
        cantidadPagosAprobados: 0,
        cantidadReembolsos: 0,
        cobradoHuerfanoCentavos: 0,
        reembolsadoHuerfanoCentavos: 0,
      };
      mapa.set(periodo, resumen);
    }
    return resumen;
  };

  for (const pago of pagosActivos) {
    if (pago.estado !== "payment.succeeded") continue;
    const resumen = obtenerResumen(pago.periodoFacturacion);
    resumen.cobradoBrutoCentavos += pago.montoCentavos;
    resumen.cantidadPagosAprobados += 1;

    if (!contexto.clientePorSuscripcion.has(pago.suscripcionId)) {
      resumen.cobradoHuerfanoCentavos += pago.montoCentavos;
      casosHuerfanos.push({
        id: `suscripcion-huerfana-${pago.pagoId}`,
        categoria: "Suscripción desconocida",
        severidad: "media",
        titulo: `Pago recibido de suscripción no registrada (${pago.suscripcionId})`,
        descripcion: `Pago ${pago.pagoId} por ${formatearPesosCop(pago.montoCentavos)} (doc ${pago.documentoCliente || "N/A"}) en ${pago.periodoFacturacion} no corresponde a ningún cliente de clientes.csv.`,
        nombreCliente: null,
        documentoCliente: pago.documentoCliente || null,
        suscripcionId: pago.suscripcionId,
        periodo: pago.periodoFacturacion,
        montoCentavos: pago.montoCentavos,
        accionSugerida:
          "Verificar si falta dar de alta al cliente en el catálogo maestro.",
      });
    }
  }

  for (const reembolso of reembolsosActivos) {
    const pagoPadre = contexto.pagoPorId.get(reembolso.pagoId);
    const periodo = pagoPadre
      ? pagoPadre.periodoFacturacion
      : convertirAPeriodoBogota(reembolso.reembolsadoEn);

    const resumen = obtenerResumen(periodo);
    resumen.reembolsadoCentavos += reembolso.montoCentavos;
    resumen.cantidadReembolsos += 1;

    if (!pagoPadre) {
      resumen.reembolsadoHuerfanoCentavos += reembolso.montoCentavos;
      casosHuerfanos.push({
        id: `reembolso-huerfano-${reembolso.reembolsoId}`,
        categoria: "Reembolso huérfano",
        severidad: "media",
        titulo: `Reembolso sin pago origen registrado (${reembolso.reembolsoId})`,
        descripcion: `Se recibió devolución ${reembolso.reembolsoId} por ${formatearPesosCop(reembolso.montoCentavos)} (motivo: ${traducirMotivoPasarela(reembolso.motivo)}) sobre ${reembolso.pagoId}, el cual no existe en eventos recibidos.`,
        nombreCliente: null,
        documentoCliente: null,
        suscripcionId: null,
        periodo,
        montoCentavos: reembolso.montoCentavos,
        accionSugerida: `Consultar en PagoNorte a qué cliente pertenece ${reembolso.pagoId} (posible pago previo al histórico).`,
      });
    }
  }

  const recaudoPorPeriodo = [...mapa.values()]
    .map((r) => ({
      ...r,
      recaudoNetoCentavos: r.cobradoBrutoCentavos - r.reembolsadoCentavos,
    }))
    .sort((a, b) => a.periodo.localeCompare(b.periodo));

  return { recaudoPorPeriodo, casosHuerfanos };
}

function mapearCuarentena(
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

function agruparPor<T>(
  elementos: T[],
  obtenerClave: (elemento: T) => string,
): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const elemento of elementos) {
    const clave = obtenerClave(elemento);
    const grupo = mapa.get(clave) ?? [];
    grupo.push(elemento);
    mapa.set(clave, grupo);
  }
  return mapa;
}

function sumar<T>(elementos: T[], obtenerValor: (elemento: T) => number): number {
  return elementos.reduce((total, el) => total + obtenerValor(el), 0);
}

function formatearPesosCop(centavos: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(centavos / 100);
}

function traducirMotivoPasarela(codigo?: string | null): string {
  if (!codigo) return "sin detalle";
  return ETIQUETAS_MOTIVO_PASARELA[codigo] ?? codigo;
}
