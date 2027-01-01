import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { PlataformaService } from '@core/services/plataforma.service';
import { CompanyStateDialogComponent, type StateAction } from './company-state-dialog.component';

describe('CompanyStateDialogComponent', () => {
  let service: jasmine.SpyObj<PlataformaService>;

  function create(action: StateAction) {
    service = jasmine.createSpyObj<PlataformaService>('PlataformaService', ['suspend', 'reactivate', 'close']);
    const saved = of({ id: 7, codigo: 'ACME', razonSocial: 'Acme', activa: false, plataforma: false, version: 5 });
    service.suspend.and.returnValue(saved);
    service.close.and.returnValue(saved);
    TestBed.configureTestingModule({ providers: [provideNoopAnimations(), { provide: PlataformaService, useValue: service }] });
    const fixture = TestBed.createComponent(CompanyStateDialogComponent);
    fixture.componentRef.setInput('company', { id: 7, codigo: 'ACME', razonSocial: 'Acme', version: 4 });
    fixture.componentRef.setInput('action', action);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('should require a reason', () => {
    const dialog = create('suspender');
    dialog.form.controls.motivo.setValue('   ');
    dialog.submit();
    expect(service.suspend).not.toHaveBeenCalled();

    dialog.form.controls.motivo.setValue(' Mora ');
    dialog.submit();
    expect(service.suspend).toHaveBeenCalledOnceWith(7, 'Mora', 4);
  });

  it('should close a company only when its code is typed', () => {
    const dialog = create('baja');
    dialog.form.patchValue({ motivo: 'Cierre', confirmacion: 'otra' });
    dialog.submit();
    expect(service.close).not.toHaveBeenCalled();

    dialog.form.controls.confirmacion.setValue('ACME');
    dialog.submit();
    expect(service.close).toHaveBeenCalledOnceWith(7, 'Cierre', 4, 'ACME');
  });

  it('should hand a stale company back to its caller', () => {
    const dialog = create('suspender');
    const stale: string[] = [];
    dialog.stale.subscribe(message => stale.push(message));
    service.suspend.and.returnValue(throwError(() => ({ status: 409, error: { codigo: 'CFG-008' } })));
    dialog.form.controls.motivo.setValue('Mora');

    dialog.submit();

    expect(stale.length).toBe(1);
  });
});
