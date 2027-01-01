import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CotizacionService, SessionService } from '@core/services';
import { OrdenExcepcionesComponent } from './orden-excepciones.component';

describe('OrdenExcepcionesComponent', () => {
  it('offers to ask only when offers are missing and none is waiting', () => {
    const pending = { id: 3, ordenId: 5, estado: 'PENDIENTE' };
    const pedirExcepcion = jasmine.createSpy('pedirExcepcion').and.returnValue(of([pending]));
    TestBed.configureTestingModule({
      providers: [
        { provide: CotizacionService, useValue: { excepciones: () => of([]), pedirExcepcion } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(OrdenExcepcionesComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(OrdenExcepcionesComponent);
    fixture.componentRef.setInput('orderId', 5);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.canAsk()).toBeFalse();

    fixture.componentRef.setInput('needed', true);
    expect(component.canAsk()).toBeTrue();
    component.asking.set({ kind: 'ask' });
    component.confirm('Proveedor único');

    expect(pedirExcepcion).toHaveBeenCalledOnceWith(5, 'Proveedor único');
    expect(component.canAsk()).toBeFalse();
  });
});
