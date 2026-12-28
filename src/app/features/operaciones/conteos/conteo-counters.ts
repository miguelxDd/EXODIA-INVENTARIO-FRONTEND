import { ConteoFisicoResponse } from '@core/models';

/** Users who counted at least one line, without repeating them. */
export function countersOf(conteo: ConteoFisicoResponse): number[] {
  return [...new Set((conteo.lineas ?? []).map(line => line.contadoPor).filter((id): id is number => id != null))];
}
