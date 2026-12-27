import { SCOPE_TYPE_LABELS } from '@core/constants';
import { ExpiryLight, Scope, ScopeChild, ScopeType } from '@core/models';
import { PathSegment, segmentName } from '@core/utils/location-path';

export type ExpirySeverity = 'success' | 'warn' | 'danger' | 'secondary';

export const EXPIRY_SEVERITY: Readonly<Record<ExpiryLight, ExpirySeverity>> = {
  VENCIDO: 'danger', CRITICO: 'danger', PROXIMO: 'warn', VIGENTE: 'success', SIN_VENCIMIENTO: 'secondary',
};

const SCOPE_TYPES = Object.keys(SCOPE_TYPE_LABELS) as ScopeType[];

export function parseScope(tipo: string | null, id: string | null): { tipo: ScopeType; id: number } | null {
  const parsed = Number(id);
  const type = SCOPE_TYPES.find(t => t === tipo);
  return type && Number.isInteger(parsed) && parsed > 0 ? { tipo: type, id: parsed } : null;
}

// The API's route stops before the scope itself; the screen shows both as one navigable path.
export function scopePath(scope: Scope): PathSegment[] {
  return [...scope.ruta, scope].map(s => ({ type: s.tipo, id: s.id, code: s.codigo, name: s.nombre }));
}

export function scopeTitle(scope: { tipo: ScopeType; id: number; codigo: string; nombre: string }): string {
  return `${SCOPE_TYPE_LABELS[scope.tipo]} ${segmentName({ type: scope.tipo, id: scope.id, code: scope.codigo, name: scope.nombre })}`;
}

export const childTitle = (child: ScopeChild): string => scopeTitle(child);
