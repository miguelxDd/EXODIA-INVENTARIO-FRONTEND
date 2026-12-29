import { BloqueoCambio, UnidadResponse } from '@core/models';
import {
  blockerTarget, canChangeBaseUnit, equivalentPrice, isOpenChange, localDate, universalFactor,
} from './cambio-unidad.utils';

const unit = (magnitud: UnidadResponse['magnitud'], factorReferencia: number | null) =>
  ({ magnitud, factorReferencia }) as UnidadResponse;
const blocker = (servicio: string, codigo: string, referencia: string | null) =>
  ({ servicio, codigo, referencia, mensaje: '' }) as BloqueoCambio;

describe('unit change utils', () => {
  it('should require an administrator with the four modules', () => {
    const session = (isAdmin: boolean, modules: string[]) => ({ isAdmin: () => isAdmin, can: (m: string) => modules.includes(m) });
    const all = ['catalogo', 'inventario', 'ventas', 'compras'];
    expect(canChangeBaseUnit(session(true, all) as never)).toBeTrue();
    const oneBranch = { sucursales: { modo: 'LISTA', ids: [1] }, bodegas: { modo: 'SUCURSALES', ids: [] } };
    expect(canChangeBaseUnit({ ...session(true, all), scope: () => oneBranch } as never)).toBeFalse();
    expect(canChangeBaseUnit(session(false, all) as never)).toBeFalse();
    expect(canChangeBaseUnit(session(true, ['catalogo', 'inventario', 'ventas']) as never)).toBeFalse();
  });

  it('should compute the factor only within the same magnitude', () => {
    expect(universalFactor(unit('MASA', 1), unit('MASA', 0.45359237))).toBe(2.204622621849);
    expect(universalFactor(unit('CONTEO', 1), unit('MASA', 1))).toBeNull();
    expect(universalFactor(unit('OTRA', 1), unit('OTRA', 1))).toBeNull();
  });

  it('should keep a change open until it ends and releases its locks', () => {
    expect(isOpenChange({ estado: 'APLICANDO_DOCUMENTOS', pendienteLiberar: false })).toBeTrue();
    expect(isOpenChange({ estado: 'CANCELADO', pendienteLiberar: true })).toBeTrue();
    expect(isOpenChange({ estado: 'CANCELADO', pendienteLiberar: false })).toBeFalse();
    expect(isOpenChange({ estado: 'COMPLETADO', pendienteLiberar: false })).toBeFalse();
  });

  it('should suggest the exact equivalent price with six decimals', () => {
    expect(equivalentPrice(2.1, 2.204622621849)).toBe(0.952544);
  });

  it('should format the local date', () => {
    expect(localDate(new Date(2026, 11, 7, 23, 59))).toBe('2026-12-07');
  });

  it('should open the screen of each blocking document', () => {
    expect(blockerTarget(blocker('ventas', 'VENTA_CONFIRMADA', 'VE-000010'))?.queryParams).toEqual({ numero: 'VE-000010' });
    expect(blockerTarget(blocker('compras', 'CONVERSION_NO_EXACTA', 'OC-000002'))?.commands).toEqual(['/compras', 'ordenes']);
    expect(blockerTarget(blocker('inventario', 'TRASLADO_ABIERTO', 'TRF00000001'))).toEqual(
      { commands: ['/operaciones', 'transferencias'], lookup: 'TRF00000001' });
    expect(blockerTarget(blocker('inventario', 'DOCUMENTO_PENDIENTE', 'AJU00000001'))?.commands).toEqual(['/operaciones', 'ajustes']);
    expect(blockerTarget(blocker('catalogo', 'PRODUCTO_ES_KIT', 'KIT-1'))).toBeNull();
  });

  it('should send unmigrated equivalences to the screen that brings them', () => {
    const target = blockerTarget(blocker('inventario', 'EQUIVALENCIAS_SIN_MIGRAR', 'CJ a UND'));
    expect(target?.commands).toEqual(['/catalogo', 'equivalencias']);
    expect(target?.label).toBeTruthy();
    expect(target?.lookup).toBeUndefined();
  });
});
