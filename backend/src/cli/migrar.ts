import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { grupoConexiones } from "../db/conexion.js";

const directorioActual = path.dirname(fileURLToPath(import.meta.url));

async function ejecutarMigraciones(): Promise<void> {
  const carpetaMigraciones = path.resolve(
    directorioActual,
    "../db/migraciones",
  );
  const archivos = fs
    .readdirSync(carpetaMigraciones)
    .filter((archivo) => archivo.endsWith(".sql"))
    .sort();

  for (const archivo of archivos) {
    const sql = fs.readFileSync(path.join(carpetaMigraciones, archivo), "utf8");
    await grupoConexiones.query(sql);
    console.log(`Migración aplicada: ${archivo}`);
  }
}

ejecutarMigraciones()
  .then(() => grupoConexiones.end())
  .catch(async (error) => {
    console.error("Error ejecutando migraciones:", error);
    await grupoConexiones.end();
    process.exit(1);
  });
