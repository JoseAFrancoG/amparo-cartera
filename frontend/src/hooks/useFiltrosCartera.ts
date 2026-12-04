import { useMemo, useState } from "react";
import { filtrarClientes } from "../selectores/cartera";
import type { ItemCarteraCliente, OpcionFiltro } from "../tipos";

export interface FiltrosCartera {
  filtroEstado: OpcionFiltro;
  setFiltroEstado: (filtro: OpcionFiltro) => void;
  busqueda: string;
  setBusqueda: (busqueda: string) => void;
  clientesFiltrados: ItemCarteraCliente[];
  alternarMora: () => void;
}

export function useFiltrosCartera(
  clientes: ItemCarteraCliente[] | undefined,
): FiltrosCartera {
  const [filtroEstado, setFiltroEstado] = useState<OpcionFiltro>("TODOS");
  const [busqueda, setBusqueda] = useState<string>("");

  const clientesFiltrados = useMemo(
    () => filtrarClientes(clientes ?? [], filtroEstado, busqueda),
    [clientes, filtroEstado, busqueda],
  );

  const alternarMora = () =>
    setFiltroEstado((actual) => (actual === "EN_MORA" ? "TODOS" : "EN_MORA"));

  return {
    filtroEstado,
    setFiltroEstado,
    busqueda,
    setBusqueda,
    clientesFiltrados,
    alternarMora,
  };
}
