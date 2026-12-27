import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Sucursal } from '@core/models';
import { EstructuraEmpresaService, UbicacionMhService } from '@core/services';
import { SucursalFormDialogComponent } from './sucursal-form-dialog.component';
import { branch, problem, second } from './testing-data.spec';

describe('SucursalFormDialogComponent', () => {
  let service: jasmine.SpyObj<EstructuraEmpresaService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<EstructuraEmpresaService>('EstructuraEmpresaService', ['createBranch', 'updateBranch', 'getBranch']);
    service.createBranch.and.returnValue(of(second()));
    service.updateBranch.and.returnValue(of(second()));
    TestBed.configureTestingModule({
      providers: [
        { provide: EstructuraEmpresaService, useValue: service },
        { provide: UbicacionMhService, useValue: { obtener: () => of({ departamentos: [], municipios: [], distritos: [] }) } },
      ],
    });
  });

  const create = (initial: Sucursal | null = null) => {
    const fixture = TestBed.createComponent(SucursalFormDialogComponent);
    fixture.componentRef.setInput('initial', initial);
    fixture.componentRef.setInput('branches', [branch()]);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  it('should suggest the next establishment code and omit the empty optionals', () => {
    const dialog = create();
    expect(dialog.form.controls.codEstable.value).toBe('S002');

    dialog.form.patchValue({ nombre: ' Sucursal 02 ', codEstable: 's002' });
    dialog.save();

    const [data, key] = service.createBranch.calls.mostRecent().args;
    expect(JSON.parse(JSON.stringify(data)))
      .toEqual({ nombre: 'Sucursal 02', tipoEstablecimiento: '01', codEstable: 'S002' });
    expect(key).toBeTruthy();
  });

  it('should not send an invalid form', () => {
    const dialog = create();

    dialog.form.patchValue({ nombre: '   ', codEstable: 'X1', telefono: '123' });
    dialog.save();

    expect(service.createBranch).not.toHaveBeenCalled();
    expect(dialog.form.controls.codEstable.invalid).toBeTrue();
    expect(dialog.form.controls.telefono.invalid).toBeTrue();
  });

  it('should keep the head office type fixed and send the whole record with its version', () => {
    const dialog = create(branch({ telefono: '2222-0000' }));

    expect(dialog.types().map(type => type.value)).toEqual(['02']);
    dialog.save();

    expect(service.updateBranch).toHaveBeenCalledWith(1, jasmine.objectContaining({
      tipoEstablecimiento: '02', codEstable: 'M001', telefono: '2222-0000', version: 3,
    }));
  });

  it('should show each server error on its field', () => {
    service.createBranch.and.returnValue(throwError(() => problem(409, 'CFG-048')));
    const dialog = create();
    dialog.form.patchValue({ nombre: 'Casa matriz' });

    dialog.save();

    expect(dialog.serverErrors()['nombre']).toBe('detalle CFG-048');
    expect(dialog.saving()).toBeFalse();
    dialog.form.patchValue({ nombre: 'Otra' });
    expect(dialog.serverErrors()).toEqual({});
  });

  it('should keep the key on a retry and renew it once the server says it was used', () => {
    service.createBranch.and.returnValue(throwError(() => ({ status: 503 })));
    const dialog = create();
    dialog.form.patchValue({ nombre: 'Sucursal 02' });
    dialog.save();
    dialog.save();
    const [first, retry] = service.createBranch.calls.allArgs().map(args => args[1]);
    expect(retry).toBe(first);

    service.createBranch.and.returnValue(throwError(() => problem(409, 'CFG-049')));
    dialog.save();
    dialog.save();

    expect(service.createBranch.calls.mostRecent().args[1]).not.toBe(first);
  });

  it('should take the new version after a conflict and keep what was typed', () => {
    service.updateBranch.and.returnValue(throwError(() => problem(409, 'CFG-008')));
    service.getBranch.and.returnValue(of(second({ version: 9, telefono: '7777-7777', nombre: 'Renombrada' })));
    const dialog = create(second());
    dialog.form.controls.nombre.setValue('Mi nombre');
    dialog.form.controls.nombre.markAsDirty();

    dialog.save();

    expect(dialog.form.controls.nombre.value).toBe('Mi nombre');
    expect(dialog.form.controls.telefono.value).toBe('7777-7777');
    service.updateBranch.and.returnValue(of(second()));
    dialog.save();
    expect(service.updateBranch.calls.mostRecent().args[1].version).toBe(9);
  });
});
