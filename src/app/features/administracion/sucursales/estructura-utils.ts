import type { Sucursal } from '@core/models';

const next = (codes: readonly string[], fallback: number) =>
  Math.max(fallback - 1, ...codes.map(code => Number(code.slice(1)) || 0)) + 1;

const pad = (value: number) => String(Math.min(value, 999)).padStart(3, '0');

/** Next free `S00n`; the head office already takes number one. */
export function suggestEstablishmentCode(branches: readonly Sucursal[]): string {
  return `S${pad(next(branches.map(branch => branch.codEstable), 2))}`;
}

export function suggestPointCode(branch: Sucursal): string {
  return `P${pad(next(branch.puntosVenta.map(register => register.codPuntoVenta), 1))}`;
}
