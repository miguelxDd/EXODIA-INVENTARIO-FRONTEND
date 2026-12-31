import { readApiError } from '@core/utils/api-error';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { errorText } from '@shared/utils/resource';

const anyLine = (campo: string) => campo.replace(/\[\d+\]|\.\d+(?=\.|$)/g, '.*');

/**
 * Puts the errors of a rejected request under their fields. Returns the text for the banner, or null when the
 * response names none of the `shown` fields. `prefix` is the part of the request path the form does not have.
 */
export function showFieldErrors(
  fields: ServerFieldErrors, error: unknown, shown: readonly string[], prefix?: RegExp,
): string | null {
  const api = readApiError(error);
  const errores = api.errores.map(e => prefix && e.campo ? { ...e, campo: e.campo.replace(prefix, '') } : e);
  if (!errores.some(e => e.campo && shown.includes(anyLine(e.campo)))) return null;
  const apiError = { ...api, errores };
  fields.show({ apiError });
  return errorText({ apiError }, shown);
}
