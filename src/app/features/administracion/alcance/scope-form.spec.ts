import type { BodegaResponse, Sucursal } from '@core/models';
import { buildScopeForm, isOpenScope, restricts, scopeFromForm } from './scope-form';
import { buildStructure } from './scope-structure';
import { scopeSummary } from './scope-summary';

const register = (id: number, sucursalId: number) => ({
  id, sucursalId, codigo: `CJ${id}`, numero: id, nombre: `Caja 0${id}`, codPuntoVenta: `P00${id}`, activo: true, version: 1,
});
const branch = (id: number, nombre: string, registers: number[], main = false): Sucursal => ({
  id, codigo: `S0${id}`, nombre, esCasaMatriz: main, activa: true, estado: 'ACTIVA', tipoEstablecimiento: '02',
  codEstable: `M00${id}`, codigosVerificados: true, version: 1, puntosVenta: registers.map(r => register(r, id)),
});
const warehouse = (id: number, nombre: string, sucursal: number): BodegaResponse =>
  ({ id, codigo: `B${id}`, nombre, sucursal: { id: sucursal, asignada: true } }) as BodegaResponse;

describe('User scope editor', () => {
  const structure = buildStructure(
    [branch(1, 'Casa matriz', [1, 2], true), branch(2, 'Sucursal 02', [3, 4])],
    [warehouse(10, 'Bodega principal', 1), warehouse(20, 'Bodega secundaria', 2), warehouse(21, 'Bodega anexa', 2)],
  );
  const group = (form: ReturnType<typeof buildScopeForm>, id: number) => form.controls.branches.controls[String(id)];

  it('starts with every branch', () => {
    const form = buildScopeForm(structure);
    expect(form.valid).toBeTrue();
    expect(isOpenScope(scopeFromForm(form, structure))).toBeTrue();
  });

  it('keeps whole branches open to what they get later', () => {
    const form = buildScopeForm(structure);
    form.controls.mode.setValue('LISTA');
    group(form, 2).controls.selected.setValue(true);
    expect(scopeFromForm(form, structure)).toEqual({
      sucursales: { modo: 'LISTA', ids: [2] },
      bodegas: { modo: 'SUCURSALES', ids: [] },
      puntosVenta: { modo: 'SUCURSALES', ids: [] },
    });
  });

  it('lists only the dimension that was narrowed and names it', () => {
    const form = buildScopeForm(structure);
    form.controls.mode.setValue('LISTA');
    group(form, 2).controls.selected.setValue(true);
    group(form, 2).controls.full.setValue(false);
    group(form, 2).controls.warehouses.setValue([20]);
    const scope = scopeFromForm(form, structure);
    expect(scope.bodegas).toEqual({ modo: 'LISTA', ids: [20] });
    expect(scope.puntosVenta.modo).toBe('SUCURSALES');
    expect(scopeSummary(scope, structure)).toEqual(['Sucursal 02: Bodega secundaria y todas sus cajas']);
  });

  it('refuses no branch and no register anywhere', () => {
    const form = buildScopeForm(structure);
    form.controls.mode.setValue('LISTA');
    expect(form.invalid).toBeTrue();
    group(form, 2).controls.selected.setValue(true);
    group(form, 2).controls.full.setValue(false);
    group(form, 2).controls.registers.setValue([]);
    expect(form.errors?.['scope']).toContain('al menos una caja');
  });

  it('reads back what was saved', () => {
    const saved = {
      sucursales: { modo: 'LISTA' as const, ids: [2] },
      bodegas: { modo: 'LISTA' as const, ids: [20] },
      puntosVenta: { modo: 'LISTA' as const, ids: [3, 4] },
    };
    const form = buildScopeForm(structure, saved);
    expect(group(form, 2).controls.full.value).toBeFalse();
    expect(group(form, 1).controls.selected.value).toBeFalse();
    const again = scopeFromForm(form, structure, saved);
    expect(again.bodegas).toEqual(saved.bodegas);
    expect(restricts(saved, again)).toBeFalse();
  });

  it('cannot narrow warehouses it cannot read', () => {
    const blind = buildStructure([branch(1, 'Casa matriz', [1], true)], null);
    const form = buildScopeForm(blind, {
      sucursales: { modo: 'LISTA', ids: [1] }, bodegas: { modo: 'LISTA', ids: [10] }, puntosVenta: { modo: 'SUCURSALES', ids: [] },
    });
    expect(form.invalid).toBeTrue();
  });
});
