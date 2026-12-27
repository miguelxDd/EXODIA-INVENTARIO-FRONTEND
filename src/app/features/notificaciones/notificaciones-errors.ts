import { NOTIFICACIONES_UI } from '@core/constants/notificaciones.constants';
import { forbiddenText, readApiError } from '@core/utils/api-error';

const COMMON = NOTIFICACIONES_UI.COMMON;

export function errorStatus(error: unknown): number {
  return (error as { status?: number })?.status ?? 0;
}

/** The server explains rejected data; outages and permissions get a text that says what to do. */
export function notificacionError(error: unknown, fallback: string): string {
  const status = errorStatus(error);
  if (status === 403) return forbiddenText(error, COMMON.FORBIDDEN);
  const server = readApiError(error).mensajeServidor;
  if (status === 503) return server ?? COMMON.UNAVAILABLE;
  if (status >= 400 && status < 500) return server ?? fallback;
  return fallback;
}
