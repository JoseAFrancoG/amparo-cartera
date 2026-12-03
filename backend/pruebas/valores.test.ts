import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ErrorIntegridadDatos } from "../src/errores.js";
import {
  CERO_CENTAVOS,
  crearCentavos,
  crearCentavosNoNegativos,
  diferenciaCentavos,
  formatearCop,
  sumarCentavos,
} from "../src/dominio/valores/dinero.js";
import { sonMismoDocumento } from "../src/dominio/valores/documento.js";
import {
  crearPeriodo,
  esPeriodoValido,
  periodoDesdeFechaBogota,
} from "../src/dominio/valores/periodo.js";

describe("Value object Centavos", () => {
  it("acepta enteros y rechaza fracciones o valores no finitos", () => {
    assert.equal(crearCentavos(4990000), 4990000);
    assert.equal(crearCentavos(-2500), -2500);

    assert.throws(() => crearCentavos(12.5), ErrorIntegridadDatos);
    assert.throws(() => crearCentavos(Number.NaN), ErrorIntegridadDatos);
    assert.throws(() => crearCentavos(Number.POSITIVE_INFINITY), ErrorIntegridadDatos);
  });

  it("no admite montos negativos provenientes de la pasarela", () => {
    assert.equal(crearCentavosNoNegativos(0), CERO_CENTAVOS);
    assert.throws(
      () => crearCentavosNoNegativos(-1),
      ErrorIntegridadDatos,
    );
  });

  it("suma y resta sin perder la unidad", () => {
    const total = sumarCentavos([
      crearCentavos(1000),
      crearCentavos(2500),
      CERO_CENTAVOS,
    ]);
    assert.equal(total, 3500);
    assert.equal(diferenciaCentavos(crearCentavos(5000), total), 1500);
  });

  it("formatea en pesos colombianos sin decimales", () => {
    assert.match(formatearCop(crearCentavos(4990000)), /49\.900/);
  });
});

describe("Value object PeriodoFacturacion", () => {
  it("solo acepta meses AAAA-MM válidos", () => {
    assert.equal(esPeriodoValido("2026-10"), true);
    assert.equal(esPeriodoValido("2026-13"), false);
    assert.equal(esPeriodoValido("2026-1"), false);
    assert.equal(esPeriodoValido("202610"), false);

    assert.equal(crearPeriodo("2026-10"), "2026-10");
    assert.throws(() => crearPeriodo("2026-13"), ErrorIntegridadDatos);
  });

  it("deriva el periodo en hora de Bogotá", () => {
    assert.equal(
      periodoDesdeFechaBogota("2026-11-01T02:40:00Z"),
      "2026-10",
    );
  });
});

describe("Value object Documento", () => {
  it("compara identidad por dígitos, ignorando formato", () => {
    assert.equal(sonMismoDocumento("CC 1.045.007", "1045007"), true);
    assert.equal(sonMismoDocumento("1.045.007", "1.045.008"), false);
  });
});
