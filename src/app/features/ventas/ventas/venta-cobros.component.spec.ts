import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { CobrosVenta, Venta } from '@core/models';
import { SessionService, VentaCajaService } from '@core/services';
import { of, throwError } from 'rxjs';
import { VentaCobrosComponent } from './venta-cobros.component';

describe('VentaCobrosComponent', () => {
  const state = (patch: Partial<CobrosVenta> = {}): CobrosVenta =>
    ({ valor: 10, cobrado: 4, pendiente: 6, porReintegrar: 0, cobros: [], ...patch });
  let caja: jasmine.SpyObj<VentaCajaService>;

  function render(value: CobrosVenta) {
    caja = jasmine.createSpyObj<VentaCajaService>('VentaCajaService', ['cobros', 'cobrar', 'reintegrarCobro']);
    caja.cobros.and.returnValue(of(value));
    caja.cobrar.and.returnValue(of(state({ cobrado: 10, pendiente: 0 })));
    TestBed.configureTestingModule({
      imports: [VentaCobrosComponent],
      providers: [{ provide: VentaCajaService, useValue: caja }, { provide: SessionService, useValue: { can: () => true } }],
    }).overrideComponent(VentaCobrosComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(VentaCobrosComponent);
    fixture.componentRef.setInput('sale', { id: 7, numero: 'VE-000007' } as Venta);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('proposes what is left and never more than that', () => {
    const component = render(state());
    component.openCharge();
    expect(component.amount()).toBe(6);
    component.amount.set(7);
    expect(component.chargeReady()).toBeFalse();
    component.amount.set(6);
    component.charge();
    expect(caja.cobrar).toHaveBeenCalledWith(7, { forma: 'EFECTIVO', importe: 6 }, jasmine.any(String));
    expect(component.canCharge()).toBeFalse();
  });

  it('marks the field instead of sending an incomplete payment', () => {
    const component = render(state());
    component.openCharge();
    component.form.set('TARJETA');
    component.charge();
    expect(component.tokenError()).not.toBeNull();
    expect(caja.cobrar).not.toHaveBeenCalled();
  });

  it('asks for the card token', () => {
    const component = render(state());
    component.openCharge();
    component.form.set('TARJETA');
    expect(component.chargeReady()).toBeFalse();
    component.token.set('tok_prueba');
    expect(component.chargeReady()).toBeTrue();
  });

  it('keeps the key when the same payment is retried and says there is no open shift', () => {
    const component = render(state());
    caja.cobrar.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Caja: no hay turno abierto' } })));
    component.openCharge();
    component.charge();
    component.charge();
    expect(caja.cobrar.calls.argsFor(0)[2]).toBe(caja.cobrar.calls.argsFor(1)[2]);
    expect(component.noShift()).toBeTrue();
  });

  it('reads the charges again when the answer is lost, before offering a retry', () => {
    const component = render(state());
    caja.cobrar.and.returnValue(throwError(() => new HttpErrorResponse({ status: 504 })));
    component.openCharge();
    caja.cobros.and.returnValue(of(state({ cobros: [{ id: 5, estado: 'PENDIENTE' } as CobrosVenta['cobros'][number]] })));
    component.charge();
    expect(component.charging()).toBeFalse();
    expect(component.notice()).not.toBeNull();
  });

  it('keeps the dialog and the key when the lost charge never got registered', () => {
    const component = render(state());
    caja.cobrar.and.returnValue(throwError(() => new HttpErrorResponse({ status: 504 })));
    component.openCharge();
    component.charge();
    component.charge();
    expect(component.charging()).toBeTrue();
    expect(caja.cobrar.calls.argsFor(0)[2]).toBe(caja.cobrar.calls.argsFor(1)[2]);
  });
});
