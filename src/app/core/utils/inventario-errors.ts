import { INVENTARIO_UI } from '@core/constants';
import type { ApiFieldError } from '@core/models';
import { forbiddenText, readApiError } from '@core/utils/api-error';

type HttpFailure = { status?: number; userMessage?: string; apiError?: unknown };

const COMMON = INVENTARIO_UI.COMMON;

export function inventarioErrorMessage(error: unknown, fallback: string): string {
  const failure = (error ?? {}) as HttpFailure;
  switch (failure.status) {
    case 400:
    case 404: return ruleText(error) ?? fallback;
    case 403: return forbiddenText(error, COMMON.FORBIDDEN);
    case 503: return COMMON.UNAVAILABLE;
    case 409: return failure.userMessage ?? COMMON.CONFLICT;
    case 422: return failure.userMessage ?? fallback;
    default: return fallback;
  }
}

// Messages that only name an internal id say nothing to the user, so the screen text wins.
const INTERNAL_ID = /\bid\s*[:=#]?\s*\d+/i;

function ruleText(error: unknown): string | null {
  const api = readApiError(error);
  const failure = (error ?? {}) as HttpFailure;
  if (api.errores.length) return api.errores.map(fieldText).join('. ');
  const text = api.mensajeServidor ?? (failure.apiError ? null : failure.userMessage ?? null);
  return text && !INTERNAL_ID.test(text) ? text : null;
}

function fieldText({ campo, mensaje }: ApiFieldError): string {
  return campo ? `${fieldLabel(campo)}: ${mensaje}` : mensaje;
}

export function fieldLabel(path: string): string {
  const { FIELDS, LINE } = INVENTARIO_UI.FIELD_ERRORS;
  const line = /(?:^|\.)lineas\[(\d+)\]\.?(.*)$/.exec(path);
  const name = line ? line[2] : path;
  const last = name.split('.').pop() ?? '';
  const words = last.replace(/Id$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  const label = FIELDS[name] ?? FIELDS[last] ?? words.charAt(0).toUpperCase() + words.slice(1);
  if (!line) return label;
  return label ? `${LINE(Number(line[1]) + 1)}, ${label.toLowerCase()}` : LINE(Number(line[1]) + 1);
}

type CodedFailure = HttpFailure & { codigoError?: string | null };

// Maps known API error codes to an actionable text; 403 and 503 keep the shared wording.
export function codedErrorMessage(error: unknown, fallback: string, byCode: Readonly<Record<string, string>> = {}): string {
  const failure = (error ?? {}) as CodedFailure;
  if (failure.codigoError && byCode[failure.codigoError]) return byCode[failure.codigoError];
  if (failure.status === 403 || failure.status === 503) return inventarioErrorMessage(error, fallback);
  return failure.userMessage ?? fallback;
}
