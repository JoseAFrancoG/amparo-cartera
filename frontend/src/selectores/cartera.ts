import type {
  ItemCarteraCliente,
  OpcionFiltro,
  ResumenRecaudoPeriodo,
} from "../tipos";

export function filtrarClientes(
  clientes: ItemCarteraCliente[],
  filtro: OpcionFiltro,
  busqueda: string,
): ItemCarteraCliente[] {
  const consulta = busqueda.trim().toLowerCase();
  return clientes.filter((cliente) => {
    if (filtro !== "TODOS" && cliente.estado !== filtro) {
      return false;
    }
    if (!consulta) return true;
    return (
      cliente.nombre.toLowerCase().includes(consulta) ||
      cliente.documento.toLowerCase().includes(consulta) ||
      cliente.plan.toLowerCase().includes(consulta) ||
      cliente.suscripcionId.toLowerCase().includes(consulta)
    );
  });
}

export interface TotalesRecaudo {
  bruto: number;
  reembolsado: number;
  neto: number;
  cantidad: number;
}

export function calcularTotalesRecaudo(
  filas: ResumenRecaudoPeriodo[],
): TotalesRecaudo {
  return filas.reduce<TotalesRecaudo>(
    (acumulado, fila) => ({
      bruto: acumulado.bruto + fila.cobradoBrutoCentavos,
      reembolsado: acumulado.reembolsado + fila.reembolsadoCentavos,
      neto: acumulado.neto + fila.recaudoNetoCentavos,
      cantidad: acumulado.cantidad + fila.cantidadPagosAprobados,
    }),
    { bruto: 0, reembolsado: 0, neto: 0, cantidad: 0 },
  );
}
