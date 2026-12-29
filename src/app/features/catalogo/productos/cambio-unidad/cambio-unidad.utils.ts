import { hasCompanyScope } from '@core/utils/scope-options';
import type { Alcance } from '@core/models/alcance.model';
import { CATALOGO_UI } from '@core/constants';
import { formatQuantity } from '@core/utils/format-quantity';
import { BloqueoCambio, CambioUnidadResponse, ParticipanteCambio, UnidadResponse } from '@core/models';
import { SessionService } from '@core/services';

const REQUIRED_MODULES = ['catalogo', 'inventario', 'ventas', 'compras'] as const;

// The API delegates the caller's session to the other services, so all their modules are needed.
export function canChangeBaseUnit(session: Pick<SessionService, 'isAdmin' | 'can'> & { scope?: () => Alcance | null }): boolean {
  return session.isAdmin() && REQUIRED_MODULES.every(module => session.can(module))
    && hasCompanyScope(session.scope?.());
}

export function isOpenChange(change: Pick<CambioUnidadResponse, 'estado' | 'pendienteLiberar'>): boolean {
  return change.pendienteLiberar || (change.estado !== 'COMPLETADO' && change.estado !== 'CANCELADO');
}

/** New units in one old unit, or null when the magnitudes differ and the user has to state it. */
export function universalFactor(from: UnidadResponse, to: UnidadResponse): number | null {
  if (from.magnitud === 'OTRA' || from.magnitud !== to.magnitud || !from.factorReferencia || !to.factorReferencia) {
    return null;
  }
  return Number((from.factorReferencia / to.factorReferencia).toFixed(12));
}

export const equivalentPrice = (price: number, factor: number): number => Number((price / factor).toFixed(6));

export const shortUnit = (unit: UnidadResponse): string => unit.abreviatura || unit.codigo;

export function localDate(date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function summaryOf<T>(
  list: readonly { participante: ParticipanteCambio; resumen?: unknown }[] | undefined,
  participant: ParticipanteCambio,
): T | null {
  return (list?.find(item => item.participante === participant)?.resumen as T | undefined) ?? null;
}

export interface BlockerTarget {
  readonly commands: readonly string[];
  readonly queryParams?: Readonly<Record<string, string>>;
  /** Code that has to be looked up to open the exact document; `commands` is the fallback. */
  readonly lookup?: string;
  readonly label?: string;
}

const INVENTORY_SECTIONS: Readonly<Record<string, readonly string[]>> = {
  RESERVA_ACTIVA: ['/inventario', 'stock'],
  PICKING_ABIERTO: ['/operaciones', 'picking'],
  TRASLADO_ABIERTO: ['/operaciones', 'transferencias'],
  CONTEO_EN_PROGRESO: ['/operaciones', 'conteos'],
  DOCUMENTO_PENDIENTE: ['/operaciones', 'recepciones'],
  CONVERSION_NO_EXACTA: ['/inventario', 'stock'],
};

export function blockerTarget(blocker: BloqueoCambio): BlockerTarget | null {
  const reference = blocker.referencia?.trim() ?? '';
  if (blocker.codigo === 'EQUIVALENCIAS_SIN_MIGRAR') {
    return { commands: ['/catalogo', 'equivalencias'], label: CATALOGO_UI.UNIT_CHANGE.UNMIGRATED_LINK };
  }
  if (/^VE-\d+$/i.test(reference)) return { commands: ['/ventas', 'ventas'], queryParams: { numero: reference } };
  if (/^OC-\d+$/i.test(reference)) return { commands: ['/compras', 'ordenes'], queryParams: { numero: reference } };
  if (blocker.codigo === 'PROMOCION_NO_EXACTA') return { commands: ['/ventas', 'promociones'] };
  if (blocker.servicio !== 'inventario') return null;
  let section = INVENTORY_SECTIONS[blocker.codigo];
  if (!section) return null;
  if (blocker.codigo === 'DOCUMENTO_PENDIENTE' && !/^REC/i.test(reference)) section = ['/operaciones', 'ajustes'];
  return { commands: section, lookup: reference || undefined };
}

export const usdUnit = (value: number): string => `$${formatQuantity(value, 2, 6)}`;
export const usdTotal = (value: number): string => `$${formatQuantity(value, 2, 2)}`;
