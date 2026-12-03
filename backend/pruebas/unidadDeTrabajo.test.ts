import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Pool } from "pg";
import { enTransaccion } from "../src/db/unidadDeTrabajo.js";

function crearPoolFalso(registro: string[]): Pool {
  return {
    async connect() {
      return {
        async query(sql: string) {
          registro.push(sql);
        },
        release() {
          registro.push("release");
        },
      };
    },
  } as unknown as Pool;
}

describe("enTransaccion", () => {
  it("hace COMMIT y libera la conexión cuando el trabajo termina bien", async () => {
    const registro: string[] = [];
    const resultado = await enTransaccion(
      crearPoolFalso(registro),
      async () => "ok",
    );

    assert.equal(resultado, "ok");
    assert.deepEqual(registro, ["BEGIN", "COMMIT", "release"]);
  });

  it("hace ROLLBACK, libera la conexión y propaga el error", async () => {
    const registro: string[] = [];

    await assert.rejects(
      enTransaccion(crearPoolFalso(registro), async () => {
        throw new Error("falló el trabajo");
      }),
      /falló el trabajo/,
    );

    assert.deepEqual(registro, ["BEGIN", "ROLLBACK", "release"]);
  });
});
