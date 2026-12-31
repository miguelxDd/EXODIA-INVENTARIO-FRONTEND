import { readApiError } from './api-error';

/** The server text plus its code, so the person can quote it to support. */
export function moneyError(error: unknown, fallback: string): string {
  const { codigo, mensaje, estado, mensajeServidor } = readApiError(error);
  const known = mensajeServidor || [0, 401, 403, 409, 422, 503].includes(estado);
  const text = known ? mensaje : fallback;
  return codigo ? `${text} (${codigo})` : text;
}

interface Failable {
  error(): unknown;
}

/** Error text of a resource; it wraps what the interceptor throws in `cause`. */
export function resourceError(resource: Failable, fallback: string): string {
  const error = resource.error() as { cause?: unknown } | null | undefined;
  return error ? moneyError(error.cause ?? error, fallback) : '';
}
