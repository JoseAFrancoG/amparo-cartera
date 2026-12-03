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

export function calcularCartera(entrada: EntradaCartera): ReporteCartera {
  const { fechaCorte } = entrada;

  const pagosActivos = entrada.pagos.filter(
    (pago) => convertirAFechaBogota(pago.ocurridoEn) <= fechaCorte,
  );
  const reembolsosActivos = entrada.reembolsos.filter(
    (reembolso) => convertirAFechaBogota(reembolso.reembolsadoEn) <= fechaCorte,
  );
  const disputasActivas = entrada.disputas.filter(
    (disputa) => convertirAFechaBogota(disputa.abiertaEn) <= fechaCorte,
  );
  const cancelacionesActivas = entrada.cancelaciones.filter(
    (cancelacion) =>
      convertirAFechaBogota(cancelacion.efectivaEn) <= fechaCorte,
  );
  const cuarentenaActiva = entrada.eventosCuarentena.filter(
    (evento) => convertirAFechaBogota(evento.creadoEn) <= fechaCorte,
  );

  const clientePorSuscripcion = new Map(
    entrada.clientes.map((cliente) => [cliente.suscripcionId, cliente]),
  );
  const pagoPorId = new Map(pagosActivos.map((pago) => [pago.pagoId, pago]));

  const reembolsosPorPago = new Map<string, RegistroReembolso[]>();
  for (const reembolso of reembolsosActivos) {
    const lista = reembolsosPorPago.get(reembolso.pagoId) ?? [];
    lista.push(reembolso);
    reembolsosPorPago.set(reembolso.pagoId, lista);
  }

  const disputasPorPago = new Map<string, RegistroDisputa[]>();
  for (const disputa of disputasActivas) {
    const lista = disputasPorPago.get(disputa.pagoId) ?? [];
    lista.push(disputa);
    disputasPorPago.set(disputa.pagoId, lista);
  }

  const cancelacionPorSuscripcion = new Map(
    cancelacionesActivas.map((cancelacion) => [
      cancelacion.suscripcionId,
      cancelacion,
    ]),
  );

  const pagosPorSuscripcion = new Map<string, RegistroPago[]>();
  for (const pago of pagosActivos) {
    const lista = pagosPorSuscripcion.get(pago.suscripcionId) ?? [];
    lista.push(pago);
    pagosPorSuscripcion.set(pago.suscripcionId, lista);
  }

  const casosParaRevisar: CasoRevision[] = [];
  const reporteClientes: ItemCarteraCliente[] = [];

  for (const cliente of entrada.clientes) {
    const cancelacion =
      cancelacionPorSuscripcion.get(cliente.suscripcionId) ?? null;
    const fechaCancelacionBogota = cancelacion
      ? convertirAFechaBogota(cancelacion.efectivaEn)
      : null;

    const periodosExigibles = obtenerPeriodosExigibles(
      cliente.fechaInicio,
      cliente.diaCobro,
      fechaCorte,
      fechaCancelacionBogota,
    );

    const pagosSuscripcion = (
      pagosPorSuscripcion.get(cliente.suscripcionId) ?? []
    ).sort((a, b) => a.ocurridoEn.localeCompare(b.ocurridoEn));

    // Detectar diferencias de formato en el documento del pagador
    const variacionesDocumento = new Set<string>();
    for (const pago of pagosSuscripcion) {
      if (pago.documentoCliente && pago.documentoCliente !== cliente.documento) {
        variacionesDocumento.add(pago.documentoCliente);
      }
    }
    if (variacionesDocumento.size > 0) {
      const mismosDigitos = [...variacionesDocumento].every(
        (doc) =>
          normalizarDigitosDocumento(doc) ===
          normalizarDigitosDocumento(cliente.documento),
      );
      casosParaRevisar.push({
        id: `formato-doc-${cliente.suscripcionId}`,
        categoria: "Calidad de datos",
        severidad: mismosDigitos ? "baja" : "media",
        titulo: `Formato de documento distinto al catálogo (${cliente.nombre})`,
        descripcion: `En eventos de PagoNorte llegó como ${[...variacionesDocumento].join(", ")} frente a ${cliente.documento} en clientes.csv.`,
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

    // Detectar suscripciones sin ningún evento de cobro
    if (
      periodosExigibles.length > 0 &&
      pagosSuscripcion.length === 0 &&
      !cancelacion
    ) {
      casosParaRevisar.push({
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

    // Detectar cobros aprobados posteriores a la cancelación
    if (cancelacion && fechaCancelacionBogota) {
      for (const pago of pagosSuscripcion) {
        const fechaPagoBogota = convertirAFechaBogota(pago.ocurridoEn);
        if (
          pago.estado === "payment.succeeded" &&
          pago.ocurridoEn > cancelacion.efectivaEn
        ) {
          casosParaRevisar.push({
            id: `post-cancelacion-${pago.pagoId}`,
            categoria: "Cobro post-cancelación",
            severidad: "alta",
            titulo: `Cobro aprobado después de cancelación (${cliente.nombre})`,
            descripcion: `La suscripción se canceló con vigencia ${fechaCancelacionBogota} (${cancelacion.efectivaEn}), pero se cobró ${pago.periodoFacturacion} el ${fechaPagoBogota}.`,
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

    const detallePeriodos: DetalleEstadoPeriodo[] = [];
    const periodosAdeudados: string[] = [];
    const motivosMora: string[] = [];
    let montoAdeudadoCentavos = 0;

    for (const { periodo, fechaExigible } of periodosExigibles) {
      const pagosPeriodo = pagosSuscripcion.filter(
        (pago) => pago.periodoFacturacion === periodo,
      );

      const intentos: DetallePagoPeriodo[] = pagosPeriodo.map((pago) => {
        const reembolsosPago = reembolsosPorPago.get(pago.pagoId) ?? [];
        const reembolsadoCentavos = reembolsosPago.reduce(
          (acumulado, reembolso) => acumulado + reembolso.montoCentavos,
          0,
        );
        const disputasPago = disputasPorPago.get(pago.pagoId) ?? [];
        const enDisputa = disputasPago.length > 0;
        const motivoDisputa = disputasPago[0]?.motivo ?? null;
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
          enDisputa,
          motivoDisputa,
          codigoFallo: pago.codigoFallo,
          ocurridoEn: pago.ocurridoEn,
          versionApi: pago.versionApi,
        };
      });

      const intentosExitosos = intentos.filter(
        (intento) => intento.estado === "payment.succeeded",
      );
      const intentosElegiblesCobertura = intentosExitosos.filter(
        (intento) =>
          !intento.enDisputa &&
          intento.reembolsadoCentavos < intento.montoCentavos,
      );

      const montoOriginalElegibleCentavos = intentosElegiblesCobertura.reduce(
        (acumulado, intento) => acumulado + intento.montoCentavos,
        0,
      );
      const totalAprobadoCentavos = intentosExitosos.reduce(
        (acumulado, intento) => acumulado + intento.montoCentavos,
        0,
      );
      const totalReembolsadoCentavos = intentosExitosos.reduce(
        (acumulado, intento) => acumulado + intento.reembolsadoCentavos,
        0,
      );
      const totalNetoCentavos = intentosExitosos.reduce(
        (acumulado, intento) => acumulado + intento.netoCentavos,
        0,
      );

      // Alertar doble cobro en el mismo periodo
      if (intentosElegiblesCobertura.length > 1) {
        casosParaRevisar.push({
          id: `doble-cobro-${cliente.suscripcionId}-${periodo}`,
          categoria: "Doble cobro",
          severidad: "alta",
          titulo: `Doble cobro aprobado en ${periodo} (${cliente.nombre})`,
          descripcion: `Se registraron ${intentosElegiblesCobertura.length} pagos aprobados distintos (${intentosElegiblesCobertura.map((a) => a.pagoId).join(", ")}) para el mismo periodo.`,
          nombreCliente: cliente.nombre,
          documentoCliente: cliente.documento,
          suscripcionId: cliente.suscripcionId,
          periodo,
          montoCentavos: totalNetoCentavos - cliente.valorPlanCentavos,
          accionSugerida:
            "Revisar cobro duplicado y tramitar reembolso del excedente al cliente.",
        });
      }

      // Alertar reembolsos parciales
      for (const intento of intentosElegiblesCobertura) {
        if (
          intento.reembolsadoCentavos > 0 &&
          intento.reembolsadoCentavos < intento.montoCentavos
        ) {
          casosParaRevisar.push({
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

      // Alertar pagos en disputa
      for (const intento of intentosExitosos.filter((item) => item.enDisputa)) {
        casosParaRevisar.push({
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

      // Alertar pagos insuficientes frente al valor del plan
      if (
        montoOriginalElegibleCentavos > 0 &&
        montoOriginalElegibleCentavos < cliente.valorPlanCentavos
      ) {
        const faltante =
          cliente.valorPlanCentavos - montoOriginalElegibleCentavos;
        casosParaRevisar.push({
          id: `pago-insuficiente-${cliente.suscripcionId}-${periodo}`,
          categoria: "Pago insuficiente",
          severidad: "alta",
          titulo: `Pago inferior al valor del plan en ${periodo} (${cliente.nombre})`,
          descripcion: `Pagó ${formatearPesosCop(montoOriginalElegibleCentavos)} frente a un plan de ${formatearPesosCop(cliente.valorPlanCentavos)} (faltante ${formatearPesosCop(faltante)}). Marcado en mora.`,
          nombreCliente: cliente.nombre,
          documentoCliente: cliente.documento,
          suscripcionId: cliente.suscripcionId,
          periodo,
          montoCentavos: faltante,
          accionSugerida:
            "Cobrar saldo pendiente o validar si hubo cambio de tarifa no actualizado en clientes.",
        });
      }

      let cubierto = false;
      let motivo = "";
      let adeudadoPeriodoCentavos = 0;

      if (montoOriginalElegibleCentavos >= cliente.valorPlanCentavos) {
        cubierto = true;
        motivo =
          totalReembolsadoCentavos > 0
            ? "Cubierto (con reembolso parcial)"
            : "Pago aprobado";
      } else if (montoOriginalElegibleCentavos > 0) {
        cubierto = false;
        adeudadoPeriodoCentavos =
          cliente.valorPlanCentavos - montoOriginalElegibleCentavos;
        motivo = `Pago insuficiente (${formatearPesosCop(montoOriginalElegibleCentavos)} de ${formatearPesosCop(cliente.valorPlanCentavos)})`;
      } else if (intentosExitosos.some((intento) => intento.enDisputa)) {
        cubierto = false;
        adeudadoPeriodoCentavos = cliente.valorPlanCentavos;
        const disputa = intentosExitosos.find((intento) => intento.enDisputa)!;
        motivo = `Pago en disputa preventiva (${traducirMotivoPasarela(disputa.motivoDisputa)})`;
      } else if (
        intentosExitosos.some(
          (intento) => intento.reembolsadoCentavos >= intento.montoCentavos,
        )
      ) {
        cubierto = false;
        adeudadoPeriodoCentavos = cliente.valorPlanCentavos;
        motivo = "Pago devuelto completamente";
      } else if (intentos.some((intento) => intento.estado === "payment.failed")) {
        cubierto = false;
        adeudadoPeriodoCentavos = cliente.valorPlanCentavos;
        const codigos = [
          ...new Set(
            intentos
              .filter((intento) => intento.estado === "payment.failed")
              .map((intento) =>
                traducirMotivoPasarela(intento.codigoFallo ?? "rejected"),
              ),
          ),
        ];
        motivo = `Cobro rechazado (${codigos.join(", ")})`;
      } else {
        cubierto = false;
        adeudadoPeriodoCentavos = cliente.valorPlanCentavos;
        motivo = "Sin intentos de cobro registrados";
      }

      if (!cubierto) {
        periodosAdeudados.push(periodo);
        montoAdeudadoCentavos += adeudadoPeriodoCentavos;
        motivosMora.push(`${periodo}: ${motivo}`);
      }

      detallePeriodos.push({
        periodo,
        fechaExigible,
        cubierto,
        motivo,
        esperadoCentavos: cliente.valorPlanCentavos,
        aprobadoCentavos: totalAprobadoCentavos,
        reembolsadoCentavos: totalReembolsadoCentavos,
        netoCentavos: totalNetoCentavos,
        intentos,
      });
    }

    const estado = cancelacion
      ? "CANCELADO"
      : periodosAdeudados.length > 0
        ? "EN_MORA"
        : "AL_DIA";

    reporteClientes.push({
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
    });
  }

  // Recaudo neto por periodo y detección de movimientos huérfanos
  const mapaRecaudo = new Map<string, ResumenRecaudoPeriodo>();
  const asegurarResumenPeriodo = (periodo: string): ResumenRecaudoPeriodo => {
    let registro = mapaRecaudo.get(periodo);
    if (!registro) {
      registro = {
        periodo,
        cobradoBrutoCentavos: 0,
        reembolsadoCentavos: 0,
        recaudoNetoCentavos: 0,
        cantidadPagosAprobados: 0,
        cantidadReembolsos: 0,
        cobradoHuerfanoCentavos: 0,
        reembolsadoHuerfanoCentavos: 0,
      };
      mapaRecaudo.set(periodo, registro);
    }
    return registro;
  };

  for (const pago of pagosActivos) {
    if (pago.estado !== "payment.succeeded") continue;
    const resumen = asegurarResumenPeriodo(pago.periodoFacturacion);
    resumen.cobradoBrutoCentavos += pago.montoCentavos;
    resumen.cantidadPagosAprobados += 1;

    if (!clientePorSuscripcion.has(pago.suscripcionId)) {
      resumen.cobradoHuerfanoCentavos += pago.montoCentavos;
      casosParaRevisar.push({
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
    const pagoPadre = pagoPorId.get(reembolso.pagoId);
    const periodo = pagoPadre
      ? pagoPadre.periodoFacturacion
      : convertirAPeriodoBogota(reembolso.reembolsadoEn);

    const resumen = asegurarResumenPeriodo(periodo);
    resumen.reembolsadoCentavos += reembolso.montoCentavos;
    resumen.cantidadReembolsos += 1;

    if (!pagoPadre) {
      resumen.reembolsadoHuerfanoCentavos += reembolso.montoCentavos;
      casosParaRevisar.push({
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

  for (const eventoCuarentena of cuarentenaActiva) {
    casosParaRevisar.push({
      id: `cuarentena-${eventoCuarentena.eventoId}`,
      categoria: "Evento malformado",
      severidad: "baja",
      titulo: `Evento incompleto recibido (${eventoCuarentena.tipo} / ${eventoCuarentena.eventoId})`,
      descripcion:
        eventoCuarentena.notaProcesamiento ??
        "El evento no incluyó identificadores suficientes para asociarlo a un cliente.",
      nombreCliente: null,
      documentoCliente: null,
      suscripcionId: null,
      periodo: convertirAPeriodoBogota(eventoCuarentena.creadoEn),
      montoCentavos: null,
      accionSugerida:
        "Reportar incidencia de formato al soporte técnico de PagoNorte.",
    });
  }

  const recaudoPorPeriodo = [...mapaRecaudo.values()]
    .map((resumen) => ({
      ...resumen,
      recaudoNetoCentavos:
        resumen.cobradoBrutoCentavos - resumen.reembolsadoCentavos,
    }))
    .sort((a, b) => a.periodo.localeCompare(b.periodo));

  const ordenSeveridad = { alta: 0, media: 1, baja: 2 };
  casosParaRevisar.sort(
    (a, b) => ordenSeveridad[a.severidad] - ordenSeveridad[b.severidad],
  );

  const recaudoNetoTotalCentavos = recaudoPorPeriodo.reduce(
    (acumulado, resumen) => acumulado + resumen.recaudoNetoCentavos,
    0,
  );
  const saldoMoraTotalCentavos = reporteClientes
    .filter((cliente) => cliente.estado === "EN_MORA")
    .reduce((acumulado, cliente) => acumulado + cliente.montoAdeudadoCentavos, 0);

  return {
    fechaCorte,
    zonaHoraria: "America/Bogota",
    totales: {
      clientes: reporteClientes.length,
      alDia: reporteClientes.filter((cliente) => cliente.estado === "AL_DIA")
        .length,
      enMora: reporteClientes.filter((cliente) => cliente.estado === "EN_MORA")
        .length,
      cancelados: reporteClientes.filter(
        (cliente) => cliente.estado === "CANCELADO",
      ).length,
      recaudoNetoTotalCentavos,
      saldoMoraTotalCentavos,
      casosParaRevisar: casosParaRevisar.length,
    },
    clientes: reporteClientes,
    recaudoPorPeriodo,
    casosParaRevisar,
  };
}

function formatearPesosCop(centavos: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(centavos / 100);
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

function traducirMotivoPasarela(codigo?: string | null): string {
  if (!codigo) return "sin detalle";
  return ETIQUETAS_MOTIVO_PASARELA[codigo] ?? codigo;
}
