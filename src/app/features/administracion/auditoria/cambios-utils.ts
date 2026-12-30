import { formatDate } from '@angular/common';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { Alcance, CambioPermiso } from '@core/models';
import { listNames } from '../roles/role-errors';

const UI = ROLES_UI.AUDIT;
const D = UI.DETAIL;

export interface ChangeContext {
  actionName: (code: string) => string | undefined;
  moduleName: (code: string) => string;
  /** By branch and warehouse names, never ids. */
  scopeText: (scope: Alcance) => string;
}

export interface ChangeRow {
  id: number;
  date: string;
  actor: string;
  event: string;
  target: string;
  lines: string[];
  ip: string;
}

export function changeRow(change: CambioPermiso, context: ChangeContext): ChangeRow {
  const detail = change.detalle ?? {};
  // In a single additional permission, `nombre` is the action's, not a role's.
  const roleName = change.accion.startsWith('PERMISO_ADICIONAL') ? null : change.rol?.nombre ?? text(detail['nombre']);
  return {
    id: change.id,
    date: change.fecha,
    actor: change.actor?.id === 0 ? UI.SYSTEM_ACTOR : change.actor?.usuario ?? UI.NO_VALUE,
    event: UI.ACTIONS[change.accion] ?? change.accion,
    target: change.usuario?.usuario ?? roleName ?? UI.COMPANY,
    lines: change.accion === 'POLITICA_CAMBIADA' ? policyLines(detail) : detailLines(change, context),
    ip: change.ip ?? UI.NO_VALUE,
  };
}

function detailLines({ accion, detalle }: CambioPermiso, context: ChangeContext): string[] {
  const d = detalle ?? {};
  const lines: string[] = [];
  const names = (value: unknown, name: (code: string) => string) => {
    const list = Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
    return list.length ? listNames(list.map(name)) : '';
  };
  const actions = (value: unknown) => names(value, code => context.actionName(code) ?? D.UNKNOWN_ACTION);
  const plainNames = (value: unknown) => names(value, name => name) || D.NONE;
  const modules = (value: unknown) => names(value, context.moduleName) || D.NONE;

  if (text(d['accion'])) lines.push(D.EXTRA(context.actionName(text(d['accion'])!) ?? text(d['nombre']) ?? D.UNKNOWN_ACTION));
  if (text(d['motivo'])) lines.push(D.REASON(text(d['motivo'])!));
  if (text(d['venceEn'])) lines.push(D.UNTIL(formatDate(text(d['venceEn'])!, 'dd/MM/yyyy HH:mm', 'en-US')));
  if (text(d['copiadoDe'])) lines.push(D.COPIED_FROM(text(d['copiadoDe'])!));
  if (text(d['nombreAnterior'])) lines.push(D.RENAMED(text(d['nombreAnterior'])!));
  if ('rolesAntes' in d) lines.push(D.ROLES_BEFORE(plainNames(d['rolesAntes'])));
  if ('rolesDespues' in d) lines.push(D.ROLES_AFTER(plainNames(d['rolesDespues'])));
  if ('modulosAntes' in d) lines.push(D.MODULES_BEFORE(modules(d['modulosAntes'])), D.MODULES_AFTER(modules(d['modulosDespues'])));
  if (typeof d['administrador'] === 'boolean') lines.push(D.ADMIN(d['administrador']));
  if (accion === 'ALCANCE_CAMBIADO' && isScope(d['antes']) && isScope(d['despues'])) {
    lines.push(D.SCOPE_BEFORE(context.scopeText(d['antes'])), D.SCOPE_AFTER(context.scopeText(d['despues'])));
  }
  if (actions(d['agregadas'])) lines.push(D.ADDED(actions(d['agregadas'])));
  if (actions(d['quitadas'])) lines.push(D.REMOVED(actions(d['quitadas'])));
  if (typeof d['usuariosAfectados'] === 'number') lines.push(D.AFFECTED(d['usuariosAfectados']));
  const closed = d['sesionesCerradas'];
  if (typeof closed === 'number') lines.push(D.SESSIONS_COUNT(closed));
  if (typeof closed === 'boolean') lines.push(closed ? D.SESSIONS_CLOSED : D.SESSIONS_KEPT);
  return lines;
}

function policyLines(detail: Record<string, unknown>): string[] {
  const before = (detail['antes'] ?? {}) as Record<string, unknown>;
  const after = (detail['despues'] ?? {}) as Record<string, unknown>;
  const fields: [string, (a: string, b: string) => string, (value: unknown) => string][] = [
    ['mfa', D.POLICY_MFA, v => D.MFA[String(v)] ?? UI.NO_VALUE],
    ['mfaGraciaDias', D.POLICY_GRACE, v => String(v)],
    ['duracionSesionMinutos', D.POLICY_SESSION, v => (typeof v === 'number' ? D.MINUTES(v) : D.DEFAULT_SESSION)],
    ['revocacion', D.POLICY_REVOCATION, v => D.REVOCATION[String(v)] ?? UI.NO_VALUE],
  ];
  const lines = fields.filter(([key]) => before[key] !== after[key])
    .map(([key, line, show]) => line(show(before[key]), show(after[key])));
  return lines.length ? lines : [D.POLICY_SAME];
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function isScope(value: unknown): value is Alcance {
  const scope = value as Partial<Alcance> | null;
  return !!scope?.sucursales && !!scope.bodegas && !!scope.puntosVenta;
}
