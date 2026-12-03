import dotenv from "dotenv";

dotenv.config();

function requerido(nombre: string): string {
  const valor = process.env[nombre]?.trim();
  if (!valor) {
    throw new Error(
      `Falta la variable de entorno ${nombre}. Copia backend/.env.example a backend/.env y complétala.`,
    );
  }
  return valor;
}

function enteroPositivo(nombre: string, valorPorDefecto: number): number {
  const crudo = process.env[nombre]?.trim();
  if (!crudo) return valorPorDefecto;

  const valor = Number(crudo);
  if (!Number.isInteger(valor) || valor <= 0) {
    throw new Error(
      `La variable de entorno ${nombre} debe ser un entero positivo (recibido: "${crudo}").`,
    );
  }
  return valor;
}

const puerto = enteroPositivo("PORT", 3001);

export const configuracion = {
  puerto,
  urlBaseDatos: requerido("DATABASE_URL"),
  urlBaseApi:
    process.env.API_BASE_URL?.trim() || `http://localhost:${puerto}`,
  zonaHoraria: "America/Bogota",
} as const;
