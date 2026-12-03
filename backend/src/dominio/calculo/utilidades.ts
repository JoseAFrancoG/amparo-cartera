import { crearCentavos, type Centavos } from "../valores/dinero.js";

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

export const ORDEN_SEVERIDAD = { alta: 0, media: 1, baja: 2 } as const;

export function agruparPor<T>(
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

export function totalizarCentavos<T>(
  elementos: T[],
  obtenerValor: (elemento: T) => Centavos,
): Centavos {
  let total = 0;
  for (const elemento of elementos) total += obtenerValor(elemento);
  return crearCentavos(total, "total de centavos");
}

export function traducirMotivoPasarela(codigo?: string | null): string {
  if (!codigo) return "sin detalle";
  return ETIQUETAS_MOTIVO_PASARELA[codigo] ?? codigo;
}
