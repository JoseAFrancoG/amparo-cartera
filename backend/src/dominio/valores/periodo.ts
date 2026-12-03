import { ErrorIntegridadDatos } from "../../errores.js";
import { convertirAPeriodoBogota } from "../fechas.js";

declare const marcaPeriodo: unique symbol;

/** Mes de facturación en formato `AAAA-MM`. */
export type PeriodoFacturacion = string & { readonly [marcaPeriodo]: true };

const EXPRESION_PERIODO = /^\d{4}-(?:0[1-9]|1[0-2])$/;

export function esPeriodoValido(valor: string): boolean {
  return EXPRESION_PERIODO.test(valor);
}

export function crearPeriodo(
  valor: string,
  contexto = "periodo de facturación",
): PeriodoFacturacion {
  if (!esPeriodoValido(valor)) {
    throw new ErrorIntegridadDatos(
      `${contexto}: "${valor}" no tiene un formato AAAA-MM válido.`,
    );
  }
  return valor as PeriodoFacturacion;
}

export function periodoDesdeFechaBogota(
  marcaTiempoIso: string,
): PeriodoFacturacion {
  return crearPeriodo(
    convertirAPeriodoBogota(marcaTiempoIso),
    `periodo de ${marcaTiempoIso}`,
  );
}
