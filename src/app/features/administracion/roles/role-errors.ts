import { ROLES_UI } from '@core/constants/roles.constants';
import { readApiError } from '@core/utils/api-error';
import { adminErrorMessage } from '../admin-errors';

/** Text of the roles API errors (ACC-030 to ACC-038); anything else falls back to the generic ones. */
export function roleErrorMessage(error: unknown, fallback: string, conflict?: string): string {
  const { codigo, errores, mensajeServidor } = readApiError(error);
  const text = codigo ? ROLES_UI.ERRORS[codigo] : undefined;
  if (!text) return adminErrorMessage(error, fallback, conflict);
  if (codigo === 'ACC-035') {
    const names = errores.map(e => e.mensaje);
    if (names.length) return `${text} ${ROLES_UI.MISSING(listNames(names))}`;
    // The same code covers a scope wider than the own one, which carries no list.
    return mensajeServidor?.includes('alcance') ? ROLES_UI.SCOPE_TOO_WIDE : text;
  }
  return text;
}

export function listNames(names: readonly string[], max = 6): string {
  if (names.length <= max) return new Intl.ListFormat('es', { type: 'conjunction' }).format(names);
  return ROLES_UI.AUDIT.DETAIL.MORE(names.slice(0, max).join(', '), names.length - max);
}
