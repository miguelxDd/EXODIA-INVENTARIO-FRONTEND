import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import { EstructuraEmpresaService } from '@core/services';
import { EstadoDialogComponent, StateTarget } from './estado-dialog.component';
import { problem, register, second } from './testing-data.spec';

describe('EstadoDialogComponent', () => {
  let service: jasmine.SpyObj<EstructuraEmpresaService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<EstructuraEmpresaService>('EstructuraEmpresaService', ['setBranchActive', 'setRegisterActive', 'getBranch']);
    service.setBranchActive.and.returnValue(of(second()));
    service.setRegisterActive.and.returnValue(of(register()));
    TestBed.configureTestingModule({ providers: [{ provide: EstructuraEmpresaService, useValue: service }] });
  });

  const create = (target: StateTarget) => {
    const fixture = TestBed.createComponent(EstadoDialogComponent);
    fixture.componentRef.setInput('target', target);
    fixture.detectChanges();
    return fixture;
  };

  it('should send the version and the reason', () => {
    const dialog = create({ branch: second(), activate: false }).componentInstance;
    const done = jasmine.createSpy();
    dialog.done.subscribe(done);
    dialog.reason.setValue(' Cierre del local ');

    dialog.confirm();

    expect(service.setBranchActive).toHaveBeenCalledWith(2, false, { version: 3, motivo: 'Cierre del local' });
    expect(done).toHaveBeenCalledWith(ADMINISTRACION_UI.BRANCHES.STATE.DONE('Sucursal 02', false));
  });

  const blocked = (datos: Record<string, string[]>) => {
    service.setBranchActive.and.returnValue(throwError(() => problem(409, 'CFG-042', { datos })));
    const fixture = create({ branch: second(), activate: false });
    fixture.componentInstance.confirm();
    fixture.detectChanges();
    const content = document.body.textContent ?? '';
    const groups = fixture.componentInstance.blocking();
    fixture.destroy();
    return { content, groups };
  };
  const STATE = ADMINISTRACION_UI.BRANCHES.STATE;

  it('should list the registers and the warehouses that prevent it, each under its title', () => {
    const { content, groups } = blocked({ puntosVenta: ['Caja 03', 'Caja 04'], bodegas: ['Bodega secundaria'] });

    expect(groups).toEqual([
      { title: STATE.BLOCKING_REGISTERS, names: ['Caja 03', 'Caja 04'] },
      { title: STATE.BLOCKING_WAREHOUSES, names: ['Bodega secundaria'] },
    ]);
    for (const expected of ['Caja 04', 'Bodega secundaria', STATE.BLOCKING_WAREHOUSES, ADMINISTRACION_UI.BRANCHES.ERRORS.BRANCH_IN_USE]) {
      expect(content).toContain(expected);
    }
  });

  it('should show only the list that comes', () => {
    expect(blocked({ puntosVenta: ['Caja 03'] }).groups.map(g => g.title)).toEqual([STATE.BLOCKING_REGISTERS]);
    expect(blocked({ bodegas: ['Bodega secundaria'] }).groups.map(g => g.title)).toEqual([STATE.BLOCKING_WAREHOUSES]);
  });

  it('should leave everything as it was when Inventory cannot be asked, and allow a retry', () => {
    service.setBranchActive.and.returnValue(throwError(() => problem(503, 'CFG-046')));
    const dialog = create({ branch: second(), activate: false }).componentInstance;
    const changed = jasmine.createSpy();
    dialog.outdated.subscribe(changed);
    dialog.done.subscribe(changed);

    dialog.confirm();

    expect(dialog.failure()).toBe(ADMINISTRACION_UI.BRANCHES.ERRORS.USAGE_UNAVAILABLE);
    expect(dialog.blocking()).toEqual([]);
    expect(dialog.saving()).toBeFalse();
    expect(changed).not.toHaveBeenCalled();
  });

  it('should explain that the last active register stays', () => {
    service.setRegisterActive.and.returnValue(throwError(() => problem(409, 'CFG-044')));
    const dialog = create({ branch: second(), register: register(), activate: false }).componentInstance;

    dialog.confirm();

    expect(dialog.failure()).toBe(ADMINISTRACION_UI.BRANCHES.ERRORS.LAST_REGISTER);
  });

  it('should confirm again with the new version after a conflict', () => {
    service.setRegisterActive.and.returnValue(throwError(() => problem(409, 'CFG-008')));
    service.getBranch.and.returnValue(of(second({ puntosVenta: [register({ version: 8 })] })));
    const dialog = create({ branch: second(), register: register(), activate: true }).componentInstance;

    dialog.confirm();
    expect(dialog.failure()).toBe(ADMINISTRACION_UI.BRANCHES.ERRORS.STALE_STATE);
    dialog.confirm();

    expect(service.setRegisterActive.calls.mostRecent().args[2].version).toBe(8);
  });
});
