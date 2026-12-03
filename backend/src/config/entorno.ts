import dotenv from "dotenv";

dotenv.config();

export const configuracion = {
  puerto: Number(process.env.PORT ?? 3001),
  urlBaseDatos:
    process.env.DATABASE_URL ??
    "postgres://amparo:amparo_password@localhost:5432/amparo_cartera",
  urlBaseApi: process.env.API_BASE_URL ?? "http://localhost:3001",
  zonaHoraria: "America/Bogota",
} as const;
