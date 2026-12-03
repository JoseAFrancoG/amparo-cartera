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

export function sumar<T>(
  elementos: T[],
  obtenerValor: (elemento: T) => number,
): number {
  return elementos.reduce((total, el) => total + obtenerValor(el), 0);
}

export function formatearPesosCop(centavos: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(centavos / 100);
}

export function traducirMotivoPasarela(codigo?: string | null): string {
  if (!codigo) return "sin detalle";
  return ETIQUETAS_MOTIVO_PASARELA[codigo] ?? codigo;
}
