import { useCallback, useEffect, useState } from "react";
import type { ReporteCartera } from "../tipos";

export function useReporteCartera(fechaCorte: string) {
  const [reporte, setReporte] = useState<ReporteCartera | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState<number>(0);

  useEffect(() => {
    const controlador = new AbortController();
    let activo = true;

    setCargando(true);
    setMensajeError(null);

    fetch(`/api/cartera?cutoff=${encodeURIComponent(fechaCorte)}`, {
      signal: controlador.signal,
    })
      .then(async (respuesta) => {
        if (!respuesta.ok) {
          const cuerpo = await respuesta.json().catch(() => ({}));
          throw new Error(cuerpo.error ?? `HTTP ${respuesta.status}`);
        }
        return (await respuesta.json()) as ReporteCartera;
      })
      .then((datos) => {
        if (activo) setReporte(datos);
      })
      .catch((error) => {
        if (!controlador.signal.aborted && activo) {
          setMensajeError(
            error instanceof Error
              ? error.message
              : "No se pudo cargar el reporte de cartera.",
          );
        }
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
      controlador.abort();
    };
  }, [fechaCorte, recarga]);

  const recargar = useCallback(() => setRecarga((valor) => valor + 1), []);

  return { reporte, cargando, mensajeError, recargar };
}
