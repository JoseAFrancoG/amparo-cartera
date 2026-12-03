import { ErrorIntegridadDatos } from "../../errores.js";

declare const marcaCentavos: unique symbol;

/**
 * Importe en centavos enteros.
 *
 * El tipo marcado evita mezclar montos con otros números (conteos, días,
 * porcentajes). Admite negativos porque el recaudo neto de un periodo puede
 * serlo cuando hay reembolsos sin un pago registrado que los respalde.
 */
export type Centavos = number & { readonly [marcaCentavos]: true };

export const CERO_CENTAVOS = 0 as Centavos;

export function crearCentavos(valor: number, contexto = "monto"): Centavos {
  if (!Number.isFinite(valor) || !Number.isInteger(valor)) {
    throw new ErrorIntegridadDatos(
      `${contexto}: se esperaba un entero de centavos y llegó ${String(valor)}.`,
    );
  }
  return valor as Centavos;
}

/** Importe proveniente de la pasarela: además de entero, no puede ser negativo. */
export function crearCentavosNoNegativos(
  valor: number,
  contexto = "monto",
): Centavos {
  const centavos = crearCentavos(valor, contexto);
  if (centavos < 0) {
    throw new ErrorIntegridadDatos(
      `${contexto}: se esperaba un monto no negativo y llegó ${String(valor)}.`,
    );
  }
  return centavos;
}

export function sumarCentavos(valores: Iterable<Centavos>): Centavos {
  let total = 0;
  for (const valor of valores) total += valor;
  return crearCentavos(total, "suma de centavos");
}

export function diferenciaCentavos(
  minuendo: Centavos,
  sustraendo: Centavos,
  contexto = "diferencia de centavos",
): Centavos {
  return crearCentavos(minuendo - sustraendo, contexto);
}

export function formatearCop(centavos: Centavos): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(centavos / 100);
}
