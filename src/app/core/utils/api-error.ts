import { HTTP_ERROR_MESSAGES } from '@core/constants/ui.constants';
import type { ApiError, ApiFieldError } from '@core/models';

export const CORRELATION_HEADER = 'X-Correlation-Id';
export const OUT_OF_SCOPE_CODE = 'ACC-105';
const NOT_ALLOWED_CODE = 'ACC-104';
// Company and branch sent by this tab no longer match the session.
const CONTEXT_CODES: readonly string[] = ['ACC-103', 'ACC-109'];

type Failure = {
  status?: number;
  error?: unknown;
  headers?: { get(name: string): string | null };
  apiError?: ApiError;
};

export interface ApiErrorContext {
  sentCorrelation?: string | null;
  companyName?: string;
}

/** Reads both the former `{exito, codigoError, mensaje}` body and `application/problem+json`. */
export function readApiError(error: unknown, context: ApiErrorContext = {}): ApiError {
  const failure = (error ?? {}) as Failure;
  if (failure.apiError) return failure.apiError;
  const estado = failure.status ?? 0;
  const body = errorBody(failure.error);
  const codigo = text(body['codigo']) ?? text(body['codigoError']);
  // Out of scope and nonexistent read the same, so nothing is revealed.
  const serverText = codigo === OUT_OF_SCOPE_CODE
    ? HTTP_ERROR_MESSAGES.OUT_OF_SCOPE : text(body['detail']) ?? text(body['mensaje']);
  const accionNombre = text(body['accionNombre']);
  return {
    estado,
    codigo,
    mensaje: codeText(codigo, accionNombre, context.companyName)
      ?? userText(estado, serverText, accionNombre, context.companyName),
    mensajeServidor: serverText,
    correlacion: text(body['correlacion']) ?? failure.headers?.get(CORRELATION_HEADER)
      ?? context.sentCorrelation ?? null,
    accionRequerida: text(body['accionRequerida']),
    accionNombre,
    errores: fieldErrors(body['errores']),
  };
}

export function serverMessage(error: unknown): string | null {
  return readApiError(error).mensajeServidor;
}

/** A 403 that names the missing action beats the generic text of the screen. */
export function forbiddenText(error: unknown, fallback: string): string {
  const { accionNombre, mensaje } = readApiError(error);
  return accionNombre ? mensaje : fallback;
}

export function errorBody(raw: unknown): Record<string, unknown> {
  let body = raw;
  if (typeof raw === 'string') {
    try {
      body = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return body && typeof body === 'object' ? body as Record<string, unknown> : {};
}

function codeText(codigo: string | null, accionNombre: string | null, companyName?: string): string | null {
  if (codigo === NOT_ALLOWED_CODE && !accionNombre) return HTTP_ERROR_MESSAGES.NOT_ALLOWED(companyName);
  return codigo && CONTEXT_CODES.includes(codigo) ? HTTP_ERROR_MESSAGES.CONTEXT_CHANGED : null;
}

function userText(estado: number, serverText: string | null, accionNombre: string | null, companyName?: string): string {
  if (estado === 403 && accionNombre) return HTTP_ERROR_MESSAGES.PERMISSION(accionNombre, companyName);
  const unknownCompany = serverText?.match(/^Empresa con id (\d+) no encontrado$/);
  if (unknownCompany) return HTTP_ERROR_MESSAGES.COMPANY_CONTEXT_NOT_FOUND(unknownCompany[1]);
  if (serverText?.includes('X-Empresa-Id')) return HTTP_ERROR_MESSAGES.COMPANY_CONTEXT_REQUIRED;
  return serverText ?? statusText(estado);
}

function statusText(estado: number): string {
  switch (estado) {
    case 0: return HTTP_ERROR_MESSAGES.NETWORK;
    case 401: return HTTP_ERROR_MESSAGES.UNAUTHORIZED;
    case 403: return HTTP_ERROR_MESSAGES.FORBIDDEN;
    case 404: return HTTP_ERROR_MESSAGES.NOT_FOUND;
    case 409: return HTTP_ERROR_MESSAGES.CONFLICT;
    case 422: return HTTP_ERROR_MESSAGES.UNPROCESSABLE_ENTITY;
    case 500: return HTTP_ERROR_MESSAGES.SERVER_ERROR;
    case 503: return HTTP_ERROR_MESSAGES.SERVICE_UNAVAILABLE;
    default: return HTTP_ERROR_MESSAGES.UNEXPECTED(estado);
  }
}

function fieldErrors(raw: unknown): ApiFieldError[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item: unknown) => {
    if (typeof item === 'string') return [{ campo: null, mensaje: item }];
    const entry = errorBody(item);
    const mensaje = text(entry['mensaje']) ?? text(entry['detail']);
    return mensaje ? [{ campo: text(entry['campo']), mensaje }] : [];
  });
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}
