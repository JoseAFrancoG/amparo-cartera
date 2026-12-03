import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configuracion } from "../config/entorno.js";
import type { EventoWebhookCrudo } from "../dominio/tipos.js";

const directorioActual = path.dirname(fileURLToPath(import.meta.url));

async function reproducirEventos(): Promise<void> {
  const rutaEventos =
    process.argv[2] ??
    path.resolve(directorioActual, "../../../datos/eventos.json");
  const puntoEntrada = `${configuracion.urlBaseApi}/webhooks/pagonorte`;

  const eventos = JSON.parse(
    fs.readFileSync(rutaEventos, "utf8"),
  ) as EventoWebhookCrudo[];

  const conteos: Record<string, number> = {};

  for (let indice = 0; indice < eventos.length; indice += 1) {
    const evento = eventos[indice];
    const respuesta = await fetch(puntoEntrada, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(evento),
    });

    if (!respuesta.ok) {
      const texto = await respuesta.text();
      throw new Error(
        `Fallo en evento #${indice} (${evento.id}): HTTP ${respuesta.status} - ${texto}`,
      );
    }

    const cuerpo = (await respuesta.json()) as { estado: string };
    conteos[cuerpo.estado] = (conteos[cuerpo.estado] ?? 0) + 1;
  }

  console.log(`Eventos reproducidos (${eventos.length}) contra ${puntoEntrada}:`);
  console.table(conteos);
}

reproducirEventos().catch((error) => {
  console.error("Error reproduciendo eventos:", error);
  process.exit(1);
});
