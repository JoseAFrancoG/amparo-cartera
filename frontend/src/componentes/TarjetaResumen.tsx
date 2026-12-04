import { Card, CardContent, Typography } from "@mui/material";
import type { ReactNode } from "react";

interface PropiedadesTarjetaResumen {
  etiqueta: string;
  valor: ReactNode;
  detalle?: ReactNode;
  colorValor?: string;
  colorDetalle?: string;
  varianteValor?: "h4" | "h5";
  resaltada?: boolean;
  alHacerClic?: () => void;
}

export function TarjetaResumen({
  etiqueta,
  valor,
  detalle,
  colorValor,
  colorDetalle,
  varianteValor = "h4",
  resaltada = false,
  alHacerClic,
}: PropiedadesTarjetaResumen) {
  return (
    <Card
      onClick={alHacerClic}
      sx={{
        cursor: alHacerClic ? "pointer" : undefined,
        borderColor: resaltada ? "error.main" : undefined,
        height: "100%",
      }}
    >
      <CardContent>
        <Typography variant="caption" color="text.secondary">
          {etiqueta}
        </Typography>
        <Typography
          variant={varianteValor}
          fontWeight={700}
          sx={{ color: colorValor, mt: varianteValor === "h5" ? 0.5 : undefined }}
        >
          {valor}
        </Typography>
        {detalle && (
          <Typography
            variant="caption"
            sx={{ color: colorDetalle ?? "text.secondary" }}
          >
            {detalle}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
