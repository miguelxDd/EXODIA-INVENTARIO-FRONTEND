import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TerceroResponse } from '@core/models';
import { TerceroService } from '@core/services';
import { VentaClienteFiscalDialogComponent } from './venta-cliente-fiscal-dialog.component';

const customer = {
  id: 4, version: 2, tipoDocumento: '36', numDocumento: '06140101001019', nombre: 'Cliente', nrc: '1-1',
} as TerceroResponse;

describe('VentaClienteFiscalDialogComponent', () => {
  function create(failure?: HttpErrorResponse) {
    const terceros = jasmine.createSpyObj<TerceroService>('TerceroService', ['obtenerPorId', 'corregirDatosFiscales']);
    terceros.obtenerPorId.and.returnValue(of(customer));
    terceros.corregirDatosFiscales.and.returnValue(failure ? throwError(() => failure) : of(customer));
    TestBed.configureTestingModule({ providers: [{ provide: TerceroService, useValue: terceros }] });
    TestBed.overrideComponent(VentaClienteFiscalDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(VentaClienteFiscalDialogComponent);
    fixture.componentRef.setInput('customerId', 4);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    return { component: fixture.componentInstance, terceros };
  }

  it('sends only what changed, with the reason and the version', () => {
    const { component, terceros } = create();
    component.form.patchValue({ numDocumento: '06140101001020', motivo: ' NIT mal digitado ' });
    component.submit();
    expect(terceros.corregirDatosFiscales).toHaveBeenCalledWith(4,
      { numDocumento: '06140101001020', version: 2, motivo: 'NIT mal digitado' });
    expect(component.visible()).toBeFalse();
  });

  it('requires a reason and at least one change', () => {
    const { component, terceros } = create();
    component.submit();
    component.form.patchValue({ motivo: 'x' });
    component.submit();
    expect(component.unchanged()).toBeTrue();
    expect(terceros.corregirDatosFiscales).not.toHaveBeenCalled();
  });

  it('shows the server error under its field', () => {
    const { component } = create(new HttpErrorResponse({
      status: 400, error: { errores: [{ campo: 'numDocumento', mensaje: 'Formato de documento inválido' }] },
    }));
    component.form.patchValue({ numDocumento: '123', motivo: 'x' });
    component.submit();
    expect(component.saving.of('numDocumento')).toBe('Formato de documento inválido');
  });
});
