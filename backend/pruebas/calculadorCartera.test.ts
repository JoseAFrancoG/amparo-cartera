import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { calcularCartera } from "../src/dominio/calculadorCartera.js";
import { normalizarEventoWebhook } from "../src/dominio/normalizadorEventos.js";
import { crearCentavos } from "../src/dominio/valores/dinero.js";
import type {
  EventoWebhookCrudo,
  RegistroCancelacion,
  RegistroCliente,
  RegistroDisputa,
  RegistroEventoCuarentena,
  RegistroPago,
  RegistroReembolso,
} from "../src/dominio/tipos.js";

const directorioActual = path.dirname(fileURLToPath(import.meta.url));

function cargarDatosRealesComoIngeridos() {
  const rutaCsv = path.resolve(directorioActual, "../../datos/clientes.csv");
  const rutaJson = path.resolve(directorioActual, "../../datos/eventos.json");

  const clientes: RegistroCliente[] = fs
    .readFileSync(rutaCsv, "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((linea) => {
      const [
        documento,
        nombre,
        plan,
        valorPlan,
        fechaInicio,
        diaCobro,
        suscripcionId,
      ] = linea.split(",").map((campo) => campo.trim());
      return {
        documento,
        nombre,
        plan,
        valorPlanCentavos: crearCentavos(Math.round(Number(valorPlan) * 100)),
        fechaInicio,
        diaCobro: Number(diaCobro),
        suscripcionId,
      };
    });

  const eventos = JSON.parse(
    fs.readFileSync(rutaJson, "utf8"),
  ) as EventoWebhookCrudo[];

  const eventosVistos = new Set<string>();
  const pagos = new Map<string, RegistroPago>();
  const reembolsos = new Map<string, RegistroReembolso>();
  const disputas = new Map<string, RegistroDisputa>();
  const cancelaciones = new Map<string, RegistroCancelacion>();
  const eventosCuarentena: RegistroEventoCuarentena[] = [];

  for (const evento of eventos) {
    if (eventosVistos.has(evento.id)) continue;
    eventosVistos.add(evento.id);

    const normalizado = normalizarEventoWebhook(evento);
    if (normalizado.clase === "pago" && !pagos.has(normalizado.pago.pagoId)) {
      pagos.set(normalizado.pago.pagoId, {
        ...normalizado.pago,
        primerEventoId: evento.id,
      });
    } else if (
      normalizado.clase === "reembolso" &&
      !reembolsos.has(normalizado.reembolso.reembolsoId)
    ) {
      reembolsos.set(normalizado.reembolso.reembolsoId, {
        ...normalizado.reembolso,
        primerEventoId: evento.id,
      });
    } else if (
      normalizado.clase === "disputa" &&
      !disputas.has(normalizado.disputa.disputaId)
    ) {
      disputas.set(normalizado.disputa.disputaId, {
        ...normalizado.disputa,
        primerEventoId: evento.id,
      });
    } else if (normalizado.clase === "cancelacion") {
      if (!cancelaciones.has(normalizado.cancelacion.suscripcionId)) {
        cancelaciones.set(normalizado.cancelacion.suscripcionId, {
          ...normalizado.cancelacion,
          primerEventoId: evento.id,
        });
      }
    } else if (
      normalizado.clase === "cuarentena" ||
      normalizado.clase === "tipo_desconocido"
    ) {
      eventosCuarentena.push({
        eventoId: evento.id,
        tipo: evento.type,
        creadoEn: evento.created_at,
        estadoProcesamiento: normalizado.clase,
        notaProcesamiento: normalizado.motivo,
        cargaUtil: evento,
      });
    }
  }

  return {
    clientes,
    pagos: [...pagos.values()],
    reembolsos: [...reembolsos.values()],
    disputas: [...disputas.values()],
    cancelaciones: [...cancelaciones.values()],
    eventosCuarentena,
  };
}

describe("calcularCartera con los datos reales de Amparo al 2026-11-18", () => {
  const conjuntoDatos = cargarDatosRealesComoIngeridos();
  const reporte = calcularCartera({
    ...conjuntoDatos,
    fechaCorte: "2026-11-18",
  });

  const porDocumento = new Map(
    reporte.clientes.map((cliente) => [cliente.documento, cliente]),
  );

  it("clasifica correctamente los 15 clientes (8 AL_DIA, 6 EN_MORA, 1 CANCELADO)", () => {
    assert.equal(reporte.totales.clientes, 15);
    assert.equal(reporte.totales.alDia, 8);
    assert.equal(reporte.totales.enMora, 6);
    assert.equal(reporte.totales.cancelados, 1);
  });

  it("deja AL_DIA a Gloria Nieto (2024-06 UTC->Bogotá) y Fabio Quintero (reembolso parcial)", () => {
    assert.equal(porDocumento.get("52345007")?.estado, "AL_DIA");
    assert.equal(porDocumento.get("1012345006")?.estado, "AL_DIA");
  });

  it("deja EN_MORA a Diego, Elena, Hugo, Luis, Marta (disputa preventiva) y Nicolás (pago insuficiente)", () => {
    assert.deepEqual(porDocumento.get("1012345004")?.periodosAdeudados, [
      "2026-10",
    ]);
    assert.deepEqual(porDocumento.get("1012345005")?.periodosAdeudados, [
      "2026-09",
    ]);
    assert.deepEqual(porDocumento.get("1012345008")?.periodosAdeudados, [
      "2026-11",
    ]);
    assert.deepEqual(porDocumento.get("1012345012")?.periodosAdeudados, [
      "2026-09",
      "2026-10",
      "2026-11",
    ]);

    const marta = porDocumento.get("1012345013");
    assert.equal(marta?.estado, "EN_MORA");
    assert.deepEqual(marta?.periodosAdeudados, ["2026-10"]);

    const nicolas = porDocumento.get("1012345014");
    assert.equal(nicolas?.estado, "EN_MORA");
    assert.deepEqual(nicolas?.periodosAdeudados, ["2026-11"]);
    assert.equal(nicolas?.montoAdeudadoCentavos, 1000000);
  });

  it("marca a Irene Cabrera como CANCELADO sin cobrarle octubre", () => {
    const irene = porDocumento.get("1012345009");
    assert.equal(irene?.estado, "CANCELADO");
    assert.deepEqual(irene?.periodosAdeudados, []);
  });

  it("calcula el recaudo neto sin duplicar reintentos ni eventos reemitidos", () => {
    const octubre = reporte.recaudoPorPeriodo.find(
      (periodo) => periodo.periodo === "2026-10",
    );
    assert.equal(octubre?.cobradoBrutoCentavos, 66870000);
    assert.equal(octubre?.reembolsadoCentavos, 2000000);
    assert.equal(octubre?.recaudoNetoCentavos, 64870000);
  });

  it("recalcula dinámicamente según fechaCorte (ej. 2026-11-10 antes del día 15 de Hugo Lozano)", () => {
    const corteNov10 = calcularCartera({
      ...conjuntoDatos,
      fechaCorte: "2026-11-10",
    });
    const hugo = corteNov10.clientes.find(
      (cliente) => cliente.documento === "1012345008",
    );
    assert.equal(hugo?.estado, "AL_DIA");
    assert.deepEqual(hugo?.periodosAdeudados, []);
  });

  it("detecta todas las categorías esperadas en casosParaRevisar", () => {
    const categorias = new Set(
      reporte.casosParaRevisar.map((caso) => caso.categoria),
    );
    assert.equal(categorias.has("Pago en disputa"), true);
    assert.equal(categorias.has("Pago insuficiente"), true);
    assert.equal(categorias.has("Doble cobro"), true);
    assert.equal(categorias.has("Cobro post-cancelación"), true);
    assert.equal(categorias.has("Reembolso parcial"), true);
    assert.equal(categorias.has("Sin cobros"), true);
    assert.equal(categorias.has("Suscripción desconocida"), true);
    assert.equal(categorias.has("Reembolso huérfano"), true);
    assert.equal(categorias.has("Evento malformado"), true);
    assert.equal(categorias.has("Calidad de datos"), true);
  });
});
