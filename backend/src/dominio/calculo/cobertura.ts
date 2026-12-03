import type { DetallePagoPeriodo } from "../tipos.js";
import {
  CERO_CENTAVOS,
  diferenciaCentavos,
  formatearCop,
  type Centavos,
} from "../valores/dinero.js";
import { traducirMotivoPasarela } from "./utilidades.js";

export interface ContextoCobertura {
  valorPlanCentavos: Centavos;
  intentos: DetallePagoPeriodo[];
  exitosos: DetallePagoPeriodo[];
  montoElegibleCentavos: Centavos;
  totalReembolsadoCentavos: Centavos;
}

export interface ResultadoCobertura {
  cubierto: boolean;
  motivo: string;
  adeudadoCentavos: Centavos;
}

type ReglaCobertura = (contexto: ContextoCobertura) => ResultadoCobertura | null;

/**
 * Reglas evaluadas en orden (Chain of Responsibility): la primera que aplica
 * define la cobertura. El orden reproduce la precedencia del cálculo original.
 */
const reglas: ReglaCobertura[] = [
  (contexto) =>
    contexto.montoElegibleCentavos >= contexto.valorPlanCentavos
      ? {
          cubierto: true,
          motivo:
            contexto.totalReembolsadoCentavos > 0
              ? "Cubierto (con reembolso parcial)"
              : "Pago aprobado",
          adeudadoCentavos: CERO_CENTAVOS,
        }
      : null,

  (contexto) =>
    contexto.montoElegibleCentavos > 0
      ? {
          cubierto: false,
          motivo: `Pago insuficiente (${formatearCop(contexto.montoElegibleCentavos)} de ${formatearCop(contexto.valorPlanCentavos)})`,
          adeudadoCentavos: diferenciaCentavos(
            contexto.valorPlanCentavos,
            contexto.montoElegibleCentavos,
            "saldo por pago insuficiente",
          ),
        }
      : null,

  (contexto) => {
    const conDisputa = contexto.exitosos.find((intento) => intento.enDisputa);
    return conDisputa
      ? {
          cubierto: false,
          motivo: `Pago en disputa preventiva (${traducirMotivoPasarela(conDisputa.motivoDisputa)})`,
          adeudadoCentavos: contexto.valorPlanCentavos,
        }
      : null;
  },

  (contexto) =>
    contexto.exitosos.some(
      (intento) => intento.reembolsadoCentavos >= intento.montoCentavos,
    )
      ? {
          cubierto: false,
          motivo: "Pago devuelto completamente",
          adeudadoCentavos: contexto.valorPlanCentavos,
        }
      : null,

  (contexto) => {
    const fallidos = contexto.intentos.filter(
      (intento) => intento.estado === "payment.failed",
    );
    if (fallidos.length === 0) return null;

    const motivos = [
      ...new Set(
        fallidos.map((intento) =>
          traducirMotivoPasarela(intento.codigoFallo ?? "rejected"),
        ),
      ),
    ];

    return {
      cubierto: false,
      motivo: `Cobro rechazado (${motivos.join(", ")})`,
      adeudadoCentavos: contexto.valorPlanCentavos,
    };
  },
];

export function resolverCoberturaPeriodo(
  contexto: ContextoCobertura,
): ResultadoCobertura {
  for (const regla of reglas) {
    const resultado = regla(contexto);
    if (resultado) return resultado;
  }

  return {
    cubierto: false,
    motivo: "Sin intentos de cobro registrados",
    adeudadoCentavos: contexto.valorPlanCentavos,
  };
}
