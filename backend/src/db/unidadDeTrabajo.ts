import type { Pool, PoolClient } from "pg";

/** Conexión con la que operan los repositorios dentro de una transacción. */
export type Ejecutor = PoolClient;

/**
 * Ejecuta `trabajo` dentro de una transacción y garantiza COMMIT/ROLLBACK
 * y la liberación de la conexión, sin importar el resultado.
 *
 * Centraliza el ciclo BEGIN/COMMIT/ROLLBACK/release que antes se repetía
 * en cada rama del servicio de ingesta.
 */
export async function enTransaccion<T>(
  pool: Pool,
  trabajo: (ejecutor: Ejecutor) => Promise<T>,
): Promise<T> {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");
    const resultado = await trabajo(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;
  } finally {
    cliente.release();
  }
}
