import { ADMINISTRACION_UI, LOGO_RULES } from '@core/constants';
import type { LogoRejectionReason } from '@core/models';
import { errorBody, readApiError } from '@core/utils/api-error';
import { adminErrorMessage } from '../admin-errors';

const UI = ADMINISTRACION_UI.BRAND;
const INFORMATIVE_WARNING = 'Contraste bajo';

// Checked before sending: the server may drop the connection on very large files.
export function logoFileProblem(file: File): string {
  const type = file.type.toLowerCase();
  const allowed: readonly string[] = LOGO_RULES.TYPES;
  if (!allowed.includes(type)) return UI.LOGO_BAD_TYPE;
  if (type === LOGO_RULES.SVG_TYPE) return file.size > LOGO_RULES.MAX_SVG_BYTES ? UI.LOGO_SVG_TOO_BIG : '';
  return file.size > LOGO_RULES.MAX_BYTES ? UI.LOGO_TOO_BIG : '';
}

export function warningSeverity(warning: string): 'info' | 'warn' {
  return warning.startsWith(INFORMATIVE_WARNING) ? 'info' : 'warn';
}

export function brandErrorMessage(error: unknown, fallback: string): string {
  const { codigo, mensajeServidor } = readApiError(error);
  if (!codigo?.startsWith('CFG-') || !mensajeServidor) return adminErrorMessage(error, fallback);
  const data = errorBody(errorBody((error as { error?: unknown }).error)['datos']);
  const hint = codigo === 'CFG-020' ? UI.LOGO_REASON_HINTS[data['motivo'] as LogoRejectionReason] : undefined;
  return hint ? `${mensajeServidor.replace(/\.$/, '')}. ${hint}` : mensajeServidor;
}
