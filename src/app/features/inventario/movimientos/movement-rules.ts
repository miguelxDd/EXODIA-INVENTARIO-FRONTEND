import { ContenedorStockResponse, UbicacionResponse } from '@core/models';

// The server moves neither reserved stock nor containers that are on the road or empty.
export function isMovable(row: ContenedorStockResponse): boolean {
  return (row.cantidadReservada ?? 0) <= 0 && row.stockCantidad > 0 && row.estadoCodigo !== 'EN_TRANSITO' && row.estadoCodigo !== 'AGOTADO';
}

export function destinationsFor(
  locations: readonly UbicacionResponse[],
  excludedId: number | null | undefined,
  operativeOnly: boolean,
): readonly UbicacionResponse[] {
  return locations.filter(l => l.id !== excludedId && (!operativeOnly || l.tipoUbicacion !== 'STANDBY'));
}
