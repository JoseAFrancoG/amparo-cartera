import { crearPeriodo, type PeriodoFacturacion } from "./valores/periodo.js";

const ZONA_HORARIA_BOGOTA = "America/Bogota";

const formateadorFechaBogota = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA_BOGOTA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Indica si una cadena es una marca de tiempo que `Date` puede interpretar. */
export function esMarcaTiempoValida(marcaTiempoIso: string): boolean {
  return !Number.isNaN(new Date(marcaTiempoIso).getTime());
}

/**
 * Convierte una marca de tiempo ISO-8601 UTC a formato AAAA-MM-DD en hora de Bogotá.
 */
export function convertirAFechaBogota(marcaTiempoIso: string): string {
  const fecha = new Date(marcaTiempoIso);
  if (Number.isNaN(fecha.getTime())) {
    throw new Error(`Marca de tiempo inválida: ${marcaTiempoIso}`);
  }
  return formateadorFechaBogota.format(fecha);
}

/**
 * Convierte una marca de tiempo ISO-8601 UTC a formato AAAA-MM en hora de Bogotá.
 */
export function convertirAPeriodoBogota(marcaTiempoIso: string): string {
  return convertirAFechaBogota(marcaTiempoIso).slice(0, 7);
}

function obtenerDiasDelMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

function completarDosDigitos(numero: number): string {
  return String(numero).padStart(2, "0");
}

/**
 * Devuelve todos los meses calendario (AAAA-MM) cuyo día de cobro es >= fechaInicio,
 * <= fechaCorte y (si fue cancelada) <= fechaCancelacionBogota.
 */
export function obtenerPeriodosExigibles(
  fechaInicio: string,
  diaCobro: number,
  fechaCorte: string,
  fechaCancelacionBogota?: string | null,
): Array<{ periodo: PeriodoFacturacion; fechaExigible: string }> {
  const [anioInicio, mesInicio] = fechaInicio.split("-").map(Number);
  const [anioCorte, mesCorte] = fechaCorte.split("-").map(Number);

  const limiteEfectivo =
    fechaCancelacionBogota && fechaCancelacionBogota < fechaCorte
      ? fechaCancelacionBogota
      : fechaCorte;

  const periodos: Array<{
    periodo: PeriodoFacturacion;
    fechaExigible: string;
  }> = [];

  let anio = anioInicio;
  let mes = mesInicio;

  while (anio < anioCorte || (anio === anioCorte && mes <= mesCorte)) {
    const dia = Math.min(diaCobro, obtenerDiasDelMes(anio, mes));
    const fechaExigible = `${anio}-${completarDosDigitos(mes)}-${completarDosDigitos(dia)}`;
    const periodo = crearPeriodo(
      `${anio}-${completarDosDigitos(mes)}`,
      "periodo exigible",
    );

    if (fechaExigible >= fechaInicio && fechaExigible <= limiteEfectivo) {
      periodos.push({ periodo, fechaExigible });
    }

    mes += 1;
    if (mes > 12) {
      mes = 1;
      anio += 1;
    }
  }

  return periodos;
}

export function normalizarDigitosDocumento(documento: string): string {
  return documento.replace(/\D/g, "");
}
