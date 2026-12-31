import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CuentaContable } from '@core/models';
import { ContabilidadService } from '@core/services';
import { PlanPageComponent } from './plan-page.component';

const account = (id: number, codigo: string, padreId: number | null, extra: Partial<CuentaContable> = {}): CuentaContable => ({
  id, codigo, nombre: `Cuenta ${codigo}`, padreId, clase: 'ACTIVO', naturaleza: 'DEUDORA', imputable: true, cuentaControl: null,
  requiereTercero: false, requiereCentroCosto: false, requiereProyecto: false, requiereSucursal: false, activa: true,
  version: 3, ...extra,
});

describe('PlanPageComponent', () => {
  function create() {
    const api = {
      cuentas: () => of([account(2, '11', 1), account(1, '1', null, { imputable: false })]),
      actualizarCuenta: jasmine.createSpy('actualizarCuenta').and.returnValue(of({})),
      crearCuenta: jasmine.createSpy('crearCuenta').and.returnValue(of({})),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }] });
    TestBed.overrideComponent(PlanPageComponent, { set: { template: '' } });
    return { api, component: TestBed.createComponent(PlanPageComponent).componentInstance };
  }

  it('shows the accounts as a tree ordered by code', () => {
    const { component } = create();
    expect(component.rows().map(r => [r.cuenta.codigo, r.nivel])).toEqual([['1', 0], ['11', 1]]);
    expect(component.parents().map(p => p.label)).toEqual(['1 · Cuenta 1']);
  });

  it('edits with the version and without the code or class', () => {
    const { component, api } = create();
    component.open(account(2, '11', 1));
    component.save();
    const [id, change] = api.actualizarCuenta.calls.mostRecent().args;
    expect(id).toBe(2);
    expect(change.version).toBe(3);
    expect(change.codigo).toBeUndefined();
  });

  it('does not create an account without its required data', () => {
    const { component, api } = create();
    component.open(null);
    component.save();
    expect(api.crearCuenta).not.toHaveBeenCalled();
  });
});
