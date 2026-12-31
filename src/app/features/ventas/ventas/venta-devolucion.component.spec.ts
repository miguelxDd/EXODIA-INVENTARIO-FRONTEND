import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { VENTAS_DEVOLUCION_UI } from '@core/constants';
import { DevolucionVenta, Venta } from '@core/models';
import { SessionService, VentaService } from '@core/services';
import { of } from 'rxjs';
import { VentaDevolucionComponent } from './venta-devolucion.component';

describe('VentaDevolucionComponent', () => {
  const sale = (extra: Partial<Venta> = {}, devuelta = 0): Venta => ({
    id: 7, numero: 'VE-000007', estado: 'DESPACHADA', estadoDte: 'RECHAZADO',
    lineas: [{ id: 1, productoId: 11, cantidad: 2, cantidadDevuelta: devuelta }],
    ...extra,
  } as Venta);
  let ventas: jasmine.SpyObj<VentaService>;

  function render(value: Venta, returns: DevolucionVenta[] = []) {
    ventas = jasmine.createSpyObj<VentaService>('VentaService', ['devoluciones', 'pedirDevolucion', 'cerrarSinDocumento', 'ajustarDocumento']);
    ventas.ajustarDocumento.and.returnValue(of({} as DevolucionVenta));
    ventas.devoluciones.and.returnValue(of(returns));
    ventas.pedirDevolucion.and.returnValue(of({} as DevolucionVenta));
    TestBed.configureTestingModule({
      imports: [VentaDevolucionComponent],
      providers: [provideRouter([]), { provide: VentaService, useValue: ventas },
        { provide: SessionService, useValue: { can: () => true } }],
    }).overrideComponent(VentaDevolucionComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(VentaDevolucionComponent);
    fixture.componentRef.setInput('sale', value);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('pide solo lo que el usuario indica', () => {
    const component = render(sale());
    component.openRequest();
    component.reason.set('No la acepta');
    expect(component.requestReady()).toBeFalse();
    component.quantity(0, 1);
    component.send();
    expect(ventas.pedirDevolucion).toHaveBeenCalledWith(7, 'No la acepta', [{ lineaId: 1, cantidad: 1 }], jasmine.any(String));
  });

  it('con el documento invalidado admite devolver o facturar lo que se conserva', () => {
    const component = render(sale({ estado: 'FACTURADA', estadoDte: 'INVALIDADO' }, 1));
    expect(component.canRequest()).toBeTrue();
    expect(component.partial()).toBeTrue();
  });

  it('admite devolver con un documento vigente, pero no cerrar sin documento', () => {
    const component = render(sale({ estado: 'FACTURADA', estadoDte: 'TRANSMITIDO' }));
    expect(component.canRequest()).toBeTrue();
    expect(component.canClose()).toBeFalse();
  });

  it('pide las dos personas para ajustar una factura y ninguna para un crédito fiscal', () => {
    const pending = { id: 3, numero: 'DC-000001', estado: 'RECIBIDA', recepcionConfirmada: true, efectoPendiente: true,
      efectoFiscal: 'RESCISION', lineas: [], creadoEn: '2026-12-29T10:00:00Z' } as unknown as DevolucionVenta;
    const component = render(sale({ estado: 'FACTURADA', estadoDte: 'TRANSMITIDO', tipoDocumento: '01' }), [pending]);
    expect(component.rows()[0].adjust).toBeTrue();
    component.resolve({ id: 3, numero: 'DC-000001' });
    expect(component.peopleReady()).toBeFalse();
    component.responsible.set({ nombre: 'Ana', tipoDocumento: '13', numDocumento: '1' });
    component.applicant.set({ nombre: 'Luis', tipoDocumento: '13', numDocumento: '2' });
    component.submitResolution();
    expect(ventas.ajustarDocumento).toHaveBeenCalledWith(7, 3, jasmine.objectContaining({ responsable: jasmine.anything() }));
  });

  it('ofrece cerrar solo cuando todo volvió y no hay nada en curso', () => {
    const received = { id: 3, numero: 'DC-000001', estado: 'RECIBIDA', recepcionConfirmada: false, lineas: [], creadoEn: '2026-12-29T10:00:00Z' };
    const component = render(sale({}, 2), [received as unknown as DevolucionVenta]);
    expect(component.canClose()).toBeFalse();
    component.returns.set([{ ...received, recepcionConfirmada: true } as unknown as DevolucionVenta]);
    expect(component.canClose()).toBeTrue();
    expect(component.rows()[0].label).toBe(VENTAS_DEVOLUCION_UI.STATES.RECIBIDA);
  });
});
