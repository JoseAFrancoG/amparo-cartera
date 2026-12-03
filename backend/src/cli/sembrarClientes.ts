import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { grupoConexiones } from "../db/conexion.js";

const directorioActual = path.dirname(fileURLToPath(import.meta.url));

async function cargarClientes(): Promise<void> {
  const rutaCsv =
    process.argv[2] ??
    path.resolve(directorioActual, "../../../datos/clientes.csv");

  const contenidoCrudo = fs.readFileSync(rutaCsv, "utf8").trim();
  const lineas = contenidoCrudo.split(/\r?\n/).slice(1).filter(Boolean);

  for (const linea of lineas) {
    const [
      documento,
      nombre,
      plan,
      valorPlanPesos,
      fechaInicio,
      diaCobro,
      subscriptionId,
    ] = linea.split(",").map((campo) => campo.trim());

    const valorPlanCentavos = Math.round(Number(valorPlanPesos) * 100);

    await grupoConexiones.query(
      `INSERT INTO clientes (
        subscription_id, documento, nombre, plan, valor_plan_centavos, fecha_inicio, dia_cobro
      ) VALUES ($1, $2, $3, $4, $5, $6::date, $7)
      ON CONFLICT (subscription_id) DO UPDATE SET
        documento = EXCLUDED.documento,
        nombre = EXCLUDED.nombre,
        plan = EXCLUDED.plan,
        valor_plan_centavos = EXCLUDED.valor_plan_centavos,
        fecha_inicio = EXCLUDED.fecha_inicio,
        dia_cobro = EXCLUDED.dia_cobro`,
      [
        subscriptionId,
        documento,
        nombre,
        plan,
        valorPlanCentavos,
        fechaInicio,
        Number(diaCobro),
      ],
    );
  }

  console.log(`Clientes cargados/actualizados: ${lineas.length}`);
}

cargarClientes()
  .then(() => grupoConexiones.end())
  .catch(async (error) => {
    console.error("Error cargando clientes:", error);
    await grupoConexiones.end();
    process.exit(1);
  });
