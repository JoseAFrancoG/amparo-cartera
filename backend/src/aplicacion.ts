import cors from "@fastify/cors";
import Fastify from "fastify";
import type { Pool } from "pg";
import { grupoConexiones } from "./db/conexion.js";
import { registrarManejadorErrores } from "./manejadorErrores.js";
import { rutasCartera } from "./rutas/rutasCartera.js";
import { rutasWebhooks } from "./rutas/rutasWebhooks.js";
import { crearServicioCartera } from "./servicios/servicioCartera.js";
import { crearServicioIngesta } from "./servicios/servicioIngesta.js";

interface DependenciasAplicacion {
  pool: Pool;
}

export async function construirAplicacion(
  dependencias: DependenciasAplicacion = { pool: grupoConexiones },
) {
  const aplicacion = Fastify({ logger: true });

  await aplicacion.register(cors, {
    origin: true,
  });

  registrarManejadorErrores(aplicacion);

  const servicioIngesta = crearServicioIngesta(dependencias);
  const servicioCartera = crearServicioCartera(dependencias);

  await aplicacion.register(rutasWebhooks, { servicioIngesta });
  await aplicacion.register(rutasCartera, { servicioCartera });

  return aplicacion;
}
