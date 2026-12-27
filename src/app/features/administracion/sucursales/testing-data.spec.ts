import type { BodegaResponse, PuntoVenta, Sucursal } from '@core/models';

export const register = (changes: Partial<PuntoVenta> = {}): PuntoVenta => ({
  id: 11, sucursalId: 1, codigo: '01', numero: 1, nombre: 'Caja 01', codPuntoVenta: 'P001', activo: true, version: 2,
  ...changes,
});

export const branch = (changes: Partial<Sucursal> = {}): Sucursal => ({
  id: 1, codigo: '001', nombre: 'Casa matriz', esCasaMatriz: true, activa: true, estado: 'ACTIVA',
  tipoEstablecimiento: '02', codEstable: 'M001', codigosVerificados: true, version: 3, puntosVenta: [register()],
  ...changes,
});

export const second = (changes: Partial<Sucursal> = {}): Sucursal => branch({
  id: 2, codigo: '002', nombre: 'Sucursal 02', esCasaMatriz: false, tipoEstablecimiento: '01', codEstable: 'S002',
  puntosVenta: [register({ id: 13, sucursalId: 2, codigo: '03', numero: 3, nombre: 'Caja 03' })],
  ...changes,
});

export const problem = (status: number, codigo: string, extra: Record<string, unknown> = {}) =>
  ({ status, error: { codigo, detail: `detalle ${codigo}`, ...extra } });

export const warehouse = (changes: Partial<BodegaResponse> = {}): BodegaResponse => ({
  id: 21, codigo: 'BOD-1', nombre: 'Bodega Central', sucursal: { id: 1, nombre: 'Casa matriz', asignada: false },
  ...changes,
});

export const secondWarehouse = (): BodegaResponse => warehouse({
  id: 22, codigo: 'BOD-2', nombre: 'Bodega secundaria', sucursal: { id: 2, nombre: 'Sucursal 02', asignada: true },
});
