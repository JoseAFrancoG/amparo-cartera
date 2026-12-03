import { mapearCuarentena } from "./calculo/anomalias.js";
import type { ContextoCalculo } from "./calculo/contexto.js";
import { evaluarCliente } from "./calculo/evaluarCliente.js";
import { calcularRecaudoPorPeriodo } from "./calculo/recaudo.js";
import {
  ORDEN_SEVERIDAD,
  agruparPor,
  totalizarCentavos,
} from "./calculo/utilidades.js";
import { convertirAFechaBogota } from "./fechas.js";
import type {
  CasoRevision,
  ItemCarteraCliente,
  RegistroCancelacion,
  RegistroCliente,
  RegistroDisputa,
  RegistroEventoCuarentena,
  RegistroPago,
  RegistroReembolso,
  ReporteCartera,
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

/**
 * Orquesta el cálculo de cartera: filtra movimientos hasta la fecha de corte,
 * evalúa cada cliente y agrega el recaudo y los casos para revisar.
 * Las reglas específicas viven en `./calculo/*`.
 */
export function calcularCartera(entrada: EntradaCartera): ReporteCartera {
  const { fechaCorte } = entrada;
  const hastaCorte = (iso: string) => convertirAFechaBogota(iso) <= fechaCorte;

  const pagosActivos = entrada.pagos.filter((pago) =>
    hastaCorte(pago.ocurridoEn),
  );
  const reembolsosActivos = entrada.reembolsos.filter((reembolso) =>
    hastaCorte(reembolso.reembolsadoEn),
  );
  const disputasActivas = entrada.disputas.filter((disputa) =>
    hastaCorte(disputa.abiertaEn),
  );
  const cancelacionesActivas = entrada.cancelaciones.filter((cancelacion) =>
    hastaCorte(cancelacion.efectivaEn),
  );
  const cuarentenaActiva = entrada.eventosCuarentena.filter((evento) =>
    hastaCorte(evento.creadoEn),
  );

  const contexto: ContextoCalculo = {
    fechaCorte,
    clientePorSuscripcion: new Map(
      entrada.clientes.map((cliente) => [cliente.suscripcionId, cliente]),
    ),
    pagoPorId: new Map(pagosActivos.map((pago) => [pago.pagoId, pago])),
    pagosPorSuscripcion: agruparPor(pagosActivos, (pago) => pago.suscripcionId),
    reembolsosPorPago: agruparPor(
      reembolsosActivos,
      (reembolso) => reembolso.pagoId,
    ),
    disputasPorPago: agruparPor(disputasActivas, (disputa) => disputa.pagoId),
    cancelacionPorSuscripcion: new Map(
      cancelacionesActivas.map((cancelacion) => [
        cancelacion.suscripcionId,
        cancelacion,
      ]),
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
      alDia: clientes.filter((cliente) => cliente.estado === "AL_DIA").length,
      enMora: clientes.filter((cliente) => cliente.estado === "EN_MORA").length,
      cancelados: clientes.filter((cliente) => cliente.estado === "CANCELADO")
        .length,
      recaudoNetoTotalCentavos: totalizarCentavos(
        recaudoPorPeriodo,
        (resumen) => resumen.recaudoNetoCentavos,
      ),
      saldoMoraTotalCentavos: totalizarCentavos(
        clientes.filter((cliente) => cliente.estado === "EN_MORA"),
        (cliente) => cliente.montoAdeudadoCentavos,
      ),
      casosParaRevisar: casosParaRevisar.length,
    },
    clientes,
    recaudoPorPeriodo,
    casosParaRevisar,
  };
}
