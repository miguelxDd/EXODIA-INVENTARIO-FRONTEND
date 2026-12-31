import { ContenedorStockResponse, UbicacionResponse } from '@core/models';
import { readApiError } from '@core/utils/api-error';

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

export interface MovementFieldErrors {
  readonly ubicacionId?: string;
  readonly comentarios?: string;
}

// The movement rules answer with a code and no field: these are about what was chosen in one.
const FIELD_OF_CODE: Readonly<Record<string, keyof MovementFieldErrors>> = {
  'INV-044': 'comentarios', 'INV-045': 'ubicacionId', 'INV-047': 'ubicacionId',
};

/** The part of a rejected movement that belongs under a field; `text` is what the person reads for a coded rule. */
export function movementFieldErrors(error: unknown, text: string): MovementFieldErrors {
  const { codigo, errores } = readApiError(error);
  const found: { -readonly [K in keyof MovementFieldErrors]: string } = {};
  for (const { campo, mensaje } of errores) {
    if (campo === 'ubicacionDestinoId') found.ubicacionId = mensaje;
    if (campo === 'comentarios') found.comentarios = mensaje;
  }
  const field = codigo ? FIELD_OF_CODE[codigo] : undefined;
  if (field) found[field] ??= text;
  return found;
}
