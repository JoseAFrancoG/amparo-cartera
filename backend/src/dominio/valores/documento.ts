import { normalizarDigitosDocumento } from "../fechas.js";

/**
 * Los documentos llegan con puntos, espacios o prefijos ("CC 1.045..."), así
 * que la comparación de identidad se hace sobre sus dígitos.
 */
export function sonMismoDocumento(
  primerDocumento: string,
  segundoDocumento: string,
): boolean {
  return (
    normalizarDigitosDocumento(primerDocumento) ===
    normalizarDigitosDocumento(segundoDocumento)
  );
}
