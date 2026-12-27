import { INVENTARIO_UI } from '@core/constants';
import { forbiddenText } from '@core/utils/api-error';

type HttpFailure = { status?: number; userMessage?: string };

const COMMON = INVENTARIO_UI.COMMON;

export function inventarioErrorMessage(error: unknown, fallback: string): string {
  const failure = (error ?? {}) as HttpFailure;
  switch (failure.status) {
    case 403: return forbiddenText(error, COMMON.FORBIDDEN);
    case 503: return COMMON.UNAVAILABLE;
    case 409: return failure.userMessage ?? COMMON.CONFLICT;
    case 422: return failure.userMessage ?? fallback;
    default: return fallback;
  }
}

type CodedFailure = HttpFailure & { codigoError?: string | null };

// Maps known API error codes to an actionable text; 403 and 503 keep the shared wording.
export function codedErrorMessage(error: unknown, fallback: string, byCode: Readonly<Record<string, string>> = {}): string {
  const failure = (error ?? {}) as CodedFailure;
  if (failure.codigoError && byCode[failure.codigoError]) return byCode[failure.codigoError];
  if (failure.status === 403 || failure.status === 503) return inventarioErrorMessage(error, fallback);
  return failure.userMessage ?? fallback;
}
