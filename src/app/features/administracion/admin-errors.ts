import { HTTP_ERROR_MESSAGES } from '@core/constants';
import { ADMINISTRACION_UI } from '@core/constants/administracion.constants';
import { forbiddenText } from '@core/utils/api-error';

const COMMON = ADMINISTRACION_UI.COMMON;

export function adminErrorMessage(error: unknown, fallback: string, conflict: string = COMMON.CONFLICT): string {
  const status = (error as { status?: number })?.status;
  if (status === 403) return forbiddenText(error, COMMON.FORBIDDEN);
  if (status === 503) return COMMON.UNAVAILABLE;
  if (status === 0) return HTTP_ERROR_MESSAGES.NETWORK;
  if (status === 409) return conflict;
  return fallback;
}
