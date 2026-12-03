import type { EstadoCliente, SeveridadRevision } from "./tipos";

export function formatearPesosCop(centavos: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(centavos / 100);
}

export function formatearFechaHoraBogota(marcaTiempoIso: string): string {
  const fecha = new Date(marcaTiempoIso);
  if (Number.isNaN(fecha.getTime())) return marcaTiempoIso;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(fecha);
}

export const METADATOS_ESTADO: Record<
  EstadoCliente,
  { etiqueta: string; color: "success" | "error" | "default" }
> = {
  AL_DIA: { etiqueta: "Al día", color: "success" },
  EN_MORA: { etiqueta: "En mora", color: "error" },
  CANCELADO: { etiqueta: "Cancelado", color: "default" },
};

export const METADATOS_SEVERIDAD: Record<
  SeveridadRevision,
  { etiqueta: string; color: "error" | "warning" | "info" }
> = {
  alta: { etiqueta: "Prioridad alta", color: "error" },
  media: { etiqueta: "Prioridad media", color: "warning" },
  baja: { etiqueta: "Prioridad baja", color: "info" },
};
