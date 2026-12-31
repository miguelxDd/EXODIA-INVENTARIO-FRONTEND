import { readApiError } from '@core/utils/api-error';

/** Server text plus its code, so support can find the rule; field errors are appended. */
export function gestionError(error: unknown, fallback: string): string {
  const { estado, codigo, mensajeServidor, mensaje, errores, accionNombre } = readApiError(error);
  const base = estado === 403 && accionNombre ? mensaje : mensajeServidor ?? mensaje ?? fallback;
  const campos = errores.map(e => e.mensaje).join(' ');
  return [base, campos, codigo ? `(${codigo})` : ''].filter(Boolean).join(' ');
}
