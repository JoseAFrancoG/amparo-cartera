import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ErrorIntegridadDatos } from "../src/errores.js";
import {
  mapearCancelacion,
  mapearCliente,
  mapearPago,
  mapearReembolso,
  type FilaPago,
} from "../src/repositorios/repositorioCartera.js";

const PAGO_BASE: FilaPago = {
  payment_id: "pay_001",
  subscription_id: "sub_001",
  customer_document: "1045007",
  type: "payment.succeeded",
  amount: "4990000",
  currency: "COP",
  billing_period: "2026-10",
  failure_code: null,
  paid_at: new Date("2026-10-15T15:00:00Z"),
  failed_at: null,
  api_version: "2026-01",
  primer_evento_id: "evt_001",
};

describe("mapearPago (repositorio de cartera)", () => {
  it("usa paid_at para pagos aprobados", () => {
    const pago = mapearPago(PAGO_BASE);
    assert.equal(pago.estado, "payment.succeeded");
    assert.equal(pago.montoCentavos, 4990000);
    assert.equal(pago.periodoFacturacion, "2026-10");
    assert.equal(pago.ocurridoEn, "2026-10-15T15:00:00.000Z");
  });

  it("usa failed_at para pagos fallidos", () => {
    const pago = mapearPago({
      ...PAGO_BASE,
      type: "payment.failed",
      failure_code: "insufficient_funds",
      paid_at: null,
      failed_at: new Date("2026-10-15T16:30:00Z"),
    });
    assert.equal(pago.estado, "payment.failed");
    assert.equal(pago.codigoFallo, "insufficient_funds");
    assert.equal(pago.ocurridoEn, "2026-10-15T16:30:00.000Z");
  });

  it("falla si un pago aprobado no tiene paid_at (bug del epoch silencioso)", () => {
    assert.throws(
      () =>
        mapearPago({
          ...PAGO_BASE,
          paid_at: null,
          failed_at: new Date("2026-10-15T16:30:00Z"),
        }),
      (error: unknown) =>
        error instanceof ErrorIntegridadDatos &&
        /paid_at/.test(error.message),
    );
  });

  it("falla si un pago fallido no tiene failed_at", () => {
    assert.throws(
      () =>
        mapearPago({
          ...PAGO_BASE,
          type: "payment.failed",
          paid_at: new Date("2026-10-15T15:00:00Z"),
          failed_at: null,
        }),
      (error: unknown) =>
        error instanceof ErrorIntegridadDatos &&
        /failed_at/.test(error.message),
    );
  });

  it("rechaza montos no enteros y periodos inválidos", () => {
    assert.throws(
      () => mapearPago({ ...PAGO_BASE, amount: "49900.50" }),
      ErrorIntegridadDatos,
    );
    assert.throws(
      () => mapearPago({ ...PAGO_BASE, billing_period: "2026-13" }),
      ErrorIntegridadDatos,
    );
  });
});

describe("mapeo de otras filas de cartera", () => {
  it("mapea un cliente con su plan en centavos", () => {
    const cliente = mapearCliente({
      subscription_id: "sub_001",
      documento: "1045007",
      nombre: "Ana Pérez",
      plan: "Premium",
      valor_plan_centavos: 4990000,
      fecha_inicio: "2026-01-15",
      dia_cobro: 15,
    });
    assert.equal(cliente.valorPlanCentavos, 4990000);
    assert.equal(cliente.fechaInicio, "2026-01-15");
  });

  it("exige fechas válidas en reembolsos y cancelaciones", () => {
    assert.throws(
      () =>
        mapearReembolso({
          refund_id: "ref_001",
          payment_id: "pay_001",
          amount: "100000",
          currency: "COP",
          reason: null,
          refunded_at: null,
          primer_evento_id: "evt_002",
        }),
      ErrorIntegridadDatos,
    );

    assert.throws(
      () =>
        mapearCancelacion({
          subscription_id: "sub_001",
          customer_document: "1045007",
          reason: null,
          effective_at: null,
          primer_evento_id: "evt_003",
        }),
      ErrorIntegridadDatos,
    );
  });
});
