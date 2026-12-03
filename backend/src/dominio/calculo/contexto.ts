import type {
  RegistroCancelacion,
  RegistroCliente,
  RegistroDisputa,
  RegistroPago,
  RegistroReembolso,
} from "../tipos.js";

/** Índices compartidos por las etapas del cálculo de cartera. */
export interface ContextoCalculo {
  fechaCorte: string;
  clientePorSuscripcion: Map<string, RegistroCliente>;
  pagoPorId: Map<string, RegistroPago>;
  pagosPorSuscripcion: Map<string, RegistroPago[]>;
  reembolsosPorPago: Map<string, RegistroReembolso[]>;
  disputasPorPago: Map<string, RegistroDisputa[]>;
  cancelacionPorSuscripcion: Map<string, RegistroCancelacion>;
}
