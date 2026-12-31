import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { OrdenCompraService } from '@core/services';
import { OrdenCancelarDialogComponent } from './orden-cancelar-dialog.component';

describe('OrdenCancelarDialogComponent', () => {
  it('does not cancel without a reason and sends it trimmed', () => {
    const cancelar = jasmine.createSpy('cancelar').and.returnValue(of({ id: 4, estado: 'CANCELADA' }));
    TestBed.configureTestingModule({ providers: [{ provide: OrdenCompraService, useValue: { cancelar } }] });
    TestBed.overrideComponent(OrdenCancelarDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(OrdenCancelarDialogComponent);
    fixture.componentRef.setInput('order', { id: 4, numero: 'OC-000004' });
    const component = fixture.componentInstance;

    component.form.controls.motivo.setValue('   ');
    component.submit();
    expect(cancelar).not.toHaveBeenCalled();

    component.form.controls.motivo.setValue('  El proveedor no entrega  ');
    component.submit();
    expect(cancelar).toHaveBeenCalledOnceWith(4, 'El proveedor no entrega');
  });
});
