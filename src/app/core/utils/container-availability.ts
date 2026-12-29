import { INVENTARIO_UI } from '@core/constants';
import { ContenedorStockResponse, UbicacionResponse } from '@core/models';
import { formatQuantity } from './format-quantity';
import { roundQuantity } from './unidad-opcion';

const UI = INVENTARIO_UI.CONTENEDOR_PICKER;

/**
 * What the chosen container is for. `count` looks at what is physically there; `adjust` may also add;
 * `order` is a fill of an order that may hold reservations of its own.
 */
export type ContainerPurpose = 'count' | 'adjust' | 'shrinkage' | 'transfer' | 'picking' | 'order';

// Mirrors the server: stock only leaves a container in these states.
const OPERABLE_STATES = ['DISPONIBLE', 'RESERVADO'];
// Mirrors MatrizZonas: zones that Inventory never fills from.
const RETAINED_ZONES = ['RECIBO', 'CUARENTENA', 'DEVOLUCIONES', 'MERMA'];

export interface ContainerContext {
  readonly purpose: ContainerPurpose;
  readonly unit?: string;
  readonly location?: UbicacionResponse;
  readonly standbyLocationId?: number;
  /** Null while it cannot be told whether expired goods may be sold. */
  readonly sellsExpired: boolean | null;
  readonly today: string;
}

export interface ContainerAvailability {
  readonly amount: string;
  /** Why it cannot be chosen; null when it can. */
  readonly blocked: string | null;
  readonly notes: readonly string[];
}

export function containerAvailability(c: ContenedorStockResponse, context: ContainerContext): ContainerAvailability {
  const { purpose, unit } = context;
  const picks = purpose === 'picking' || purpose === 'order';
  const leaves = picks || purpose === 'transfer';
  const reserved = c.cantidadReservada ?? 0;
  const available = c.cantidadDisponible ?? roundQuantity(c.stockCantidad - reserved);
  const quantity = (value: number) => unit ? `${formatQuantity(value)} ${unit}` : formatQuantity(value);

  const amount = leaves ? `${UI.AVAILABLE} ${quantity(available)}` : `${UI.STOCK} ${quantity(c.stockCantidad)}`;
  const notes: string[] = [];
  if (reserved > 0 && purpose !== 'count') notes.push(UI.RESERVED(formatQuantity(reserved)));
  if (purpose === 'count') return { amount, blocked: null, notes };

  const location = context.location;
  const standby = !!location && (location.tipoUbicacion === 'STANDBY' || location.id === context.standbyLocationId);
  const expired = !!c.fechaVencimiento && c.fechaVencimiento < context.today;
  const state = OPERABLE_STATES.includes(c.estadoCodigo) ? null
    : UI.STATE(INVENTARIO_UI.STOCK.STATE_LABELS[c.estadoCodigo] ?? c.estadoCodigo);

  let blocked: string | null = null;
  // An adjustment may add stock, so nothing stops it here.
  if (purpose !== 'adjust') {
    if (state) blocked = state;
    else if (available <= 0 && !(purpose === 'order' && reserved > 0)) blocked = UI.NOTHING_AVAILABLE;
    else if (picks && standby) blocked = UI.IN_STANDBY;
    else if (picks && location?.permitePicking === false) blocked = UI.NO_PICKING;
    else if (picks && location?.tipoZona && RETAINED_ZONES.includes(location.tipoZona)) blocked = UI.RETAINED_ZONE;
    else if (picks && expired && context.sellsExpired === false) blocked = UI.EXPIRED;
  }
  if (state && !blocked) notes.push(state);
  if (standby && !picks) notes.push(UI.IN_STANDBY);
  if (expired && blocked !== UI.EXPIRED) notes.push(UI.EXPIRED);
  return { amount, blocked, notes };
}
