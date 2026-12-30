import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CotizacionVenta } from '@core/models';
import { CotizacionVentaService, ProductoCacheService, SessionService } from '@core/services';
import { CotizacionDetailPageComponent } from './cotizacion-detail-page.component';

const quote = {
  id: 7, numero: 'CV-000001', revision: 1, estado: 'ENVIADA', ventaId: null,
  lineas: [
    { id: 1, productoId: 11, cantidad: 2, cantidadAceptada: null, cantidadBase: 2, disponible: 1 },
    { id: 2, productoId: 12, cantidad: 1, cantidadAceptada: null, cantidadBase: 1, disponible: null },
  ],
} as unknown as CotizacionVenta;

describe('CotizacionDetailPageComponent', () => {
  let service: jasmine.SpyObj<CotizacionVentaService>;

  function create(): CotizacionDetailPageComponent {
    service = jasmine.createSpyObj<CotizacionVentaService>('CotizacionVentaService', ['obtener', 'ejecutar', 'pdf']);
    service.obtener.and.returnValue(of(quote));
    service.ejecutar.and.returnValue(of({ ...quote, estado: 'ACEPTADA' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CotizacionVentaService, useValue: service },
        { provide: SessionService, useValue: { can: () => true } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '7' })) } },
      ],
    });
    TestBed.overrideComponent(CotizacionDetailPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(CotizacionDetailPageComponent).componentInstance;
  }

  it('accepts only what the customer wants', () => {
    const component = create();
    component.openAccept();
    component.quantities()[1].setValue(0);
    component.submitDialog();
    expect(service.ejecutar).toHaveBeenCalledWith(7, 'aceptar',
      { lineas: [{ lineaId: 1, cantidad: 2 }, { lineaId: 2, cantidad: 0 }] }, jasmine.any(String));
  });

  it('does not accept nothing nor reject without a reason', () => {
    const component = create();
    component.openAccept();
    component.quantities().forEach(control => control.setValue(0));
    component.submitDialog();
    component.openReason('rechazar');
    component.submitDialog();
    expect(service.ejecutar).not.toHaveBeenCalled();
    expect(component.dialogError()).toContain('motivo');
  });

  it('warns when the stock does not cover the line, without blocking', () => {
    const component = create();
    expect(component.short(quote.lineas[0])).toBeTrue();
    expect(component.short(quote.lineas[1])).toBeFalse();
  });
});
