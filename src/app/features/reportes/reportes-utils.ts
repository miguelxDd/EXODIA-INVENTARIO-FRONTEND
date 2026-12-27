import { FormControl, FormGroup, Validators } from '@angular/forms';
import { REPORTES_UI } from '@core/constants/reportes.constants';
import { ReporteParametro } from '@core/models/reportes.model';

export type ParametroValor = Date | number | null;
export type ParametrosForm = FormGroup<Record<string, FormControl<ParametroValor>>>;

export interface UiError {
  status?: number;
  userMessage?: string;
}

export function loadErrorMessage(error: UiError, fallback: string): string {
  if (error.status === 403) return REPORTES_UI.COMMON.FORBIDDEN;
  if (error.status === 0 || error.status === 503 || error.status === 504) return REPORTES_UI.COMMON.UNAVAILABLE;
  return error.userMessage ?? fallback;
}

export function buildParameterForm(parameters: readonly ReporteParametro[]): ParametrosForm {
  return new FormGroup(Object.fromEntries(parameters.map(p => [
    p.nombre,
    new FormControl<ParametroValor>(null, p.obligatorio ? [Validators.required] : []),
  ])));
}

export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toParameters(values: Record<string, ParametroValor>): Record<string, string> {
  return Object.fromEntries(Object.entries(values)
    .filter((entry): entry is [string, Date | number] => entry[1] !== null && entry[1] !== undefined)
    .map(([name, value]) => [name, value instanceof Date ? toIsoDate(value) : String(value)]));
}

// Mirrors the API rule: the period runs from "desde" to "hasta" and is shorter than a year.
export function periodError(from: ParametroValor | undefined, to: ParametroValor | undefined): string | null {
  if (!(from instanceof Date) || !(to instanceof Date)) return null;
  const start = toIsoDate(from);
  const end = toIsoDate(to);
  if (end < start) return REPORTES_UI.FORM.PERIOD_ORDER;
  const limit = new Date(from.getFullYear() + 1, from.getMonth(), from.getDate());
  return end >= toIsoDate(limit) ? REPORTES_UI.FORM.PERIOD_LENGTH : null;
}

/** Blob requests carry the API error as a Blob, so the interceptor cannot read its message. */
export async function blobErrorMessage(error: UiError & { error?: unknown }, fallback: string): Promise<string> {
  if (error.error instanceof Blob) {
    try {
      const body = JSON.parse(await error.error.text()) as { mensaje?: unknown };
      if (typeof body.mensaje === 'string' && body.mensaje) return body.mensaje;
    } catch {
      // Not a JSON error body: fall through to the generic message.
    }
  }
  return loadErrorMessage({ status: error.status }, '') || fallback;
}
