import pg from "pg";
import { configuracion } from "../config/entorno.js";

export const grupoConexiones = new pg.Pool({
  connectionString: configuracion.urlBaseDatos,
});
