import cors from "@fastify/cors";
import Fastify from "fastify";
import { rutasCartera } from "./rutas/rutasCartera.js";
import { rutasWebhooks } from "./rutas/rutasWebhooks.js";

export async function construirAplicacion() {
  const aplicacion = Fastify({ logger: true });

  await aplicacion.register(cors, {
    origin: true,
  });

  await aplicacion.register(rutasWebhooks);
  await aplicacion.register(rutasCartera);

  return aplicacion;
}
