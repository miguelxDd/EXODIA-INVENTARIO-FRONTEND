import { RECOVERY_UI } from '@core/constants/cuentas.constants';
import { readApiError } from '@core/utils/api-error';

const DEFAULT_RETRY_SECONDS = 60;
const BUSY_CODE = 'ACC-011';

/** Failures shared by both recovery screens: rate limit, saturation and outages. */
export function recoveryFailure(error: unknown): { message: string; retryAt?: number } {
  const { codigo, estado } = readApiError(error);
  if (codigo === BUSY_CODE) return { message: RECOVERY_UI.BUSY };
  if (estado === 429) {
    const header = Number((error as { headers?: { get(name: string): string | null } }).headers?.get('Retry-After'));
    return { message: '', retryAt: Date.now() + (header > 0 ? header : DEFAULT_RETRY_SECONDS) * 1000 };
  }
  if (estado === 0 || estado === 503) return { message: RECOVERY_UI.UNAVAILABLE };
  return { message: RECOVERY_UI.UNEXPECTED };
}
