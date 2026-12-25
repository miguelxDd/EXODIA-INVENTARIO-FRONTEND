import { INVENTARIO_UI } from '@core/constants';

type HttpFailure = { status?: number; userMessage?: string };

const COMMON = INVENTARIO_UI.COMMON;

export function inventarioErrorMessage(error: unknown, fallback: string): string {
  const failure = (error ?? {}) as HttpFailure;
  switch (failure.status) {
    case 403: return COMMON.FORBIDDEN;
    case 503: return COMMON.UNAVAILABLE;
    case 409: return failure.userMessage ?? COMMON.CONFLICT;
    case 422: return failure.userMessage ?? fallback;
    default: return fallback;
  }
}
