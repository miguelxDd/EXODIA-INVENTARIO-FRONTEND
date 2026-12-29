import { ACCOUNT_UI } from '@core/constants/cuentas.constants';
import { readApiError } from '@core/utils/api-error';

/** Text for a failed account operation: by error code first, then by status. */
export function accountError(error: unknown, byCode: Readonly<Record<string, string>> = {}): string {
  const { codigo, estado } = readApiError(error);
  if (codigo && byCode[codigo]) return byCode[codigo];
  if (estado === 429) return ACCOUNT_UI.RATE_LIMITED;
  if (estado === 0 || estado === 503) return ACCOUNT_UI.UNAVAILABLE;
  return ACCOUNT_UI.UNEXPECTED;
}
