import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { PlataformaService, RegionalService } from '@core/services';
import { CompanyCreateDialogComponent } from './company-create-dialog.component';

describe('CompanyCreateDialogComponent', () => {
  let service: jasmine.SpyObj<PlataformaService>;

  function create() {
    service = jasmine.createSpyObj<PlataformaService>('PlataformaService', ['create']);
    service.create.and.returnValue(of({ id: 9 }));
    const regional = jasmine.createSpyObj<RegionalService>('RegionalService', ['options']);
    regional.options.and.returnValue(of({ monedas: ['USD'], zonasHorarias: ['America/El_Salvador'], idiomas: ['es'], formatos: ['es-SV'] }));
    TestBed.configureTestingModule({ providers: [
      { provide: PlataformaService, useValue: service },
      { provide: RegionalService, useValue: regional },
    ] });
    const fixture = TestBed.createComponent(CompanyCreateDialogComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function fill(component: CompanyCreateDialogComponent): void {
    component.company.patchValue({ codigo: ' ACME ', razonSocial: 'Acme' });
    component.next();
    component.admin.patchValue({ usuario: 'maria', correo: '' });
    component.next();
  }

  it('should not leave a step with invalid data', () => {
    const component = create();
    component.next();
    expect(component.step()).toBe(0);
  });

  it('should send the company with what has to be provisioned', () => {
    const component = create();
    const created: { id: number; name: string }[] = [];
    component.created.subscribe(value => created.push(value));
    fill(component);
    component.next();

    const [request, key] = service.create.calls.mostRecent().args;
    expect(request.codigo).toBe('ACME');
    expect(request.aprovisionamiento.administrador).toEqual({ usuario: 'maria', correo: undefined });
    expect(request.aprovisionamiento.bodegaPrincipal.codigo).toBe('BOD-01');
    expect(request.aprovisionamiento.regional?.formato).toBe('es-SV');
    expect(key).toBeTruthy();
    expect(created).toEqual([{ id: 9, name: 'Acme' }]);
  });

  it('should reuse the key when the same submission is retried', () => {
    const component = create();
    fill(component);
    service.create.and.returnValue(throwError(() => ({ status: 503 })));
    component.next();
    component.next();

    const keys = service.create.calls.allArgs().map(args => args[1]);
    expect(keys[0]).toBe(keys[1]);
  });

  it('should omit the administrator when it is not wanted', () => {
    const component = create();
    component.company.patchValue({ codigo: 'ACME', razonSocial: 'Acme' });
    component.next();
    component.admin.controls.crear.setValue(false);
    component.next();
    component.next();

    expect(service.create.calls.mostRecent().args[0].aprovisionamiento.administrador).toBeUndefined();
  });

  it('should go back to the first step when the code is taken', () => {
    const component = create();
    fill(component);
    service.create.and.returnValue(throwError(() => ({ status: 409, error: { codigo: 'CFG-030' } })));
    component.next();

    expect(component.step()).toBe(0);
    expect(component.error()).toContain('código');
  });
});
