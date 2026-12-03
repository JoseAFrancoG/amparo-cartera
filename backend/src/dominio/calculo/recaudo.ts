import { convertirAPeriodoBogota } from "../fechas.js";
import type {
  CasoRevision,
  RegistroPago,
  RegistroReembolso,
  ResumenRecaudoPeriodo,
} from "../tipos.js";
import type { ContextoCalculo } from "./contexto.js";
import { formatearPesosCop, traducirMotivoPasarela } from "./utilidades.js";

export function calcularRecaudoPorPeriodo(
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
    .map((resumen) => ({
      ...resumen,
      recaudoNetoCentavos:
        resumen.cobradoBrutoCentavos - resumen.reembolsadoCentavos,
    }))
    .sort((a, b) => a.periodo.localeCompare(b.periodo));

  return { recaudoPorPeriodo, casosHuerfanos };
}
