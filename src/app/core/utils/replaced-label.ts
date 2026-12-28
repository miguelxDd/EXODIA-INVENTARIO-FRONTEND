import { LOCATIONS_UI } from '@core/constants/locations.constants';
import { errorBody } from './api-error';

/** Text for a 410 INV-041 reading, or null for any other failure. */
export function replacedLabelText(error: unknown): string | null {
  const failure = (error ?? {}) as { codigoError?: string | null; error?: unknown };
  if (failure.codigoError !== 'INV-041') return null;
  const next = errorBody(failure.error)['codigoNuevo'];
  return typeof next === 'string' && next ? LOCATIONS_UI.SCAN.REPLACED(next) : LOCATIONS_UI.SCAN.REPLACED_NO_CODE;
}
