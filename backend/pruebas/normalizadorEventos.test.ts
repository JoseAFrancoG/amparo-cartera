import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  convertirAFechaBogota,
  convertirAPeriodoBogota,
} from "../src/dominio/fechas.js";
import {
  convertirMontoACentavos,
  normalizarEventoWebhook,
} from "../src/dominio/normalizadorEventos.js";

describe("convertirMontoACentavos", () => {
  it("mantiene centavos enteros para versión 2026-01", () => {
    assert.equal(convertirMontoACentavos(4990000, "2026-01"), 4990000);
  });

  it("convierte texto decimal en pesos a centavos para 2024-06 sin error de flotante", () => {
    assert.equal(convertirMontoACentavos("49900.00", "2024-06"), 4990000);
    assert.equal(convertirMontoACentavos("19900.55", "2024-06"), 1990055);
  });
});

describe("Funciones de zona horaria Bogotá", () => {
  it("convierte madrugada UTC del 1 de nov al 31 de oct en America/Bogota", () => {
    assert.equal(convertirAFechaBogota("2026-11-01T02:40:00Z"), "2026-10-31");
    assert.equal(convertirAPeriodoBogota("2026-11-01T02:40:00Z"), "2026-10");
  });

  it("convierte 2026-10-01T04:59:59Z a 2026-09-30 en America/Bogota", () => {
    assert.equal(convertirAFechaBogota("2026-10-01T04:59:59Z"), "2026-09-30");
  });
});

describe("normalizarEventoWebhook", () => {
  it("deriva el periodo de facturación en hora Bogotá para eventos 2024-06", () => {
    const resultado = normalizarEventoWebhook({
      id: "evt_b148d4901ed96f",
      api_version: "2024-06",
      type: "payment.succeeded",
      created_at: "2026-11-01T02:40:05Z",
      data: {
        payment_id: "pay_217e7e93856a0d",
        subscription_id: "sub_cb73d267ba3696",
        customer_document: "52345007",
        amount: "49900.00",
        currency: "COP",
        paid_at: "2026-11-01T02:40:00Z",
      },
    });

    assert.equal(resultado.clase, "pago");
    if (resultado.clase === "pago") {
      assert.equal(resultado.pago.montoCentavos, 4990000);
      assert.equal(resultado.pago.periodoFacturacion, "2026-10");
    }
  });

  it("envía a cuarentena un payment.failed malformado sin identificadores", () => {
    const resultado = normalizarEventoWebhook({
      id: "evt_ae93801a5376c8",
      api_version: "2026-01",
      type: "payment.failed",
      created_at: "2026-11-07T11:22:09Z",
      data: { amount: 4990000, currency: "COP" },
    });

    assert.equal(resultado.clase, "cuarentena");
  });

  it("normaliza eventos payment.disputed", () => {
    const resultado = normalizarEventoWebhook({
      id: "evt_c4a79bb9823f18",
      api_version: "2026-01",
      type: "payment.disputed",
      created_at: "2026-10-20T18:02:55Z",
      data: {
        dispute_id: "dsp_20858fd746fd24",
        payment_id: "pay_6b7f9f742bcdd2",
        amount: 7990000,
        currency: "COP",
        reason: "unrecognized_charge",
        opened_at: "2026-10-20T18:02:50Z",
      },
    });

    assert.equal(resultado.clase, "disputa");
  });
});
