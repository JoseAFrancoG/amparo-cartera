/**
 * Garantiza en tiempo de compilación que un `switch` sobre una unión
 * discriminada cubre todos los casos. Si se agrega una variante nueva,
 * TypeScript fallará aquí hasta que se maneje.
 */
export function assertNever(valor: never): never {
  throw new Error(`Caso no manejado: ${JSON.stringify(valor)}`);
}
