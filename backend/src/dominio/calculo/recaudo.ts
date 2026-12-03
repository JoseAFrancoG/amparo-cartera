import type {
  CasoRevision,
  RegistroPago,
  RegistroReembolso,
  ResumenRecaudoPeriodo,
} from "../tipos.js";
import { crearCentavos, formatearCop } from "../valores/dinero.js";
import {
  periodoDesdeFechaBogota,
  type PeriodoFacturacion,
} from "../valores/periodo.js";
import type { ContextoCalculo } from "./contexto.js";
import { traducirMotivoPasarela } from "./utilidades.js";

interface AcumuladorRecaudo {
  periodo: PeriodoFacturacion;
  cobradoBrutoCentavos: number;
  reembolsadoCentavos: number;
  cantidadPagosAprobados: number;
  cantidadReembolsos: number;
  cobradoHuerfanoCentavos: number;
  reembolsadoHuerfanoCentavos: number;
}

export function calcularRecaudoPorPeriodo(
  pagosActivos: RegistroPago[],
  reembolsosActivos: RegistroReembolso[],
  contexto: ContextoCalculo,
): {
  recaudoPorPeriodo: ResumenRecaudoPeriodo[];
  casosHuerfanos: CasoRevision[];
} {
  const mapa = new Map<PeriodoFacturacion, AcumuladorRecaudo>();
  const casosHuerfanos: CasoRevision[] = [];

  const obtenerResumen = (periodo: PeriodoFacturacion): AcumuladorRecaudo => {
    let resumen = mapa.get(periodo);
    if (!resumen) {
      resumen = {
        periodo,
        cobradoBrutoCentavos: 0,
        reembolsadoCentavos: 0,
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
        descripcion: `Pago ${pago.pagoId} por ${formatearCop(pago.montoCentavos)} (doc ${pago.documentoCliente || "N/A"}) en ${pago.periodoFacturacion} no corresponde a ningún cliente de clientes.csv.`,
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
      : periodoDesdeFechaBogota(reembolso.reembolsadoEn);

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
        descripcion: `Se recibió devolución ${reembolso.reembolsoId} por ${formatearCop(reembolso.montoCentavos)} (motivo: ${traducirMotivoPasarela(reembolso.motivo)}) sobre ${reembolso.pagoId}, el cual no existe en eventos recibidos.`,
        nombreCliente: null,
        documentoCliente: null,
        suscripcionId: null,
        periodo,
        montoCentavos: reembolso.montoCentavos,
        accionSugerida: `Consultar en PagoNorte a qué cliente pertenece ${reembolso.pagoId} (posible pago previo al histórico).`,
      });
    }
  }

  const recaudoPorPeriodo: ResumenRecaudoPeriodo[] = [...mapa.values()]
    .map((resumen) => ({
      periodo: resumen.periodo,
      cobradoBrutoCentavos: crearCentavos(
        resumen.cobradoBrutoCentavos,
        `cobrado bruto ${resumen.periodo}`,
      ),
      reembolsadoCentavos: crearCentavos(
        resumen.reembolsadoCentavos,
        `reembolsado ${resumen.periodo}`,
      ),
      recaudoNetoCentavos: crearCentavos(
        resumen.cobradoBrutoCentavos - resumen.reembolsadoCentavos,
        `recaudo neto ${resumen.periodo}`,
      ),
      cantidadPagosAprobados: resumen.cantidadPagosAprobados,
      cantidadReembolsos: resumen.cantidadReembolsos,
      cobradoHuerfanoCentavos: crearCentavos(
        resumen.cobradoHuerfanoCentavos,
        `cobrado huérfano ${resumen.periodo}`,
      ),
      reembolsadoHuerfanoCentavos: crearCentavos(
        resumen.reembolsadoHuerfanoCentavos,
        `reembolsado huérfano ${resumen.periodo}`,
      ),
    }))
    .sort((a, b) => a.periodo.localeCompare(b.periodo));

  return { recaudoPorPeriodo, casosHuerfanos };
}
