import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { PuntoVenta } from '@core/models';
import { EstructuraEmpresaService } from '@core/services';
import { CajaFormDialogComponent } from './caja-form-dialog.component';
import { problem, register, second } from './testing-data.spec';

describe('CajaFormDialogComponent', () => {
  let service: jasmine.SpyObj<EstructuraEmpresaService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<EstructuraEmpresaService>('EstructuraEmpresaService', ['createRegister', 'updateRegister', 'getBranch']);
    service.createRegister.and.returnValue(of(register()));
    service.updateRegister.and.returnValue(of(register()));
    TestBed.configureTestingModule({ providers: [{ provide: EstructuraEmpresaService, useValue: service }] });
  });

  const create = (initial: PuntoVenta | null = null) => {
    const fixture = TestBed.createComponent(CajaFormDialogComponent);
    fixture.componentRef.setInput('branch', second());
    fixture.componentRef.setInput('initial', initial);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  it('should preview the control number with the suggested and then the typed code', () => {
    const dialog = create();
    expect(dialog.preview()).toBe('DTE-01-S002P002-…');

    dialog.form.controls.codPuntoVenta.setValue('p007');

    expect(dialog.preview()).toBe('DTE-01-S002P007-…');
  });

  it('should leave name and code to the server when empty', () => {
    create().save();

    const [branchId, data] = service.createRegister.calls.mostRecent().args;
    expect(branchId).toBe(2);
    expect(JSON.parse(JSON.stringify(data))).toEqual({});
  });

  it('should require name and code when editing and send the version', () => {
    const dialog = create(register());
    dialog.form.controls.nombre.setValue('');
    dialog.save();
    expect(service.updateRegister).not.toHaveBeenCalled();

    dialog.form.controls.nombre.setValue('Mostrador');
    dialog.save();

    expect(service.updateRegister).toHaveBeenCalledWith(11, jasmine.objectContaining({ nombre: 'Mostrador', version: 2 }));
  });

  it('should show the repeated code on its field', () => {
    service.createRegister.and.returnValue(throwError(() => problem(409, 'CFG-041')));
    const dialog = create();

    dialog.save();

    expect(dialog.serverErrors()['codPuntoVenta']).toBe('detalle CFG-041');
  });

  it('should ask for a reload when the branch is inactive', () => {
    service.createRegister.and.returnValue(throwError(() => problem(409, 'CFG-045')));
    const dialog = create();
    const outdated = jasmine.createSpy();
    dialog.outdated.subscribe(outdated);

    dialog.save();

    expect(outdated).toHaveBeenCalled();
  });
});
