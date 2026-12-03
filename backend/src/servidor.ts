import { construirAplicacion } from "./aplicacion.js";
import { configuracion } from "./config/entorno.js";

const aplicacion = await construirAplicacion();

try {
  await aplicacion.listen({ port: configuracion.puerto, host: "0.0.0.0" });
} catch (error) {
  aplicacion.log.error(error);
  process.exit(1);
}
