import { TestBed } from '@angular/core/testing';
import { AprobacionVenta } from '@core/models';
import { VentaGestionService } from '@core/services';
import { of } from 'rxjs';
import { AprobacionesPageComponent } from './aprobaciones-page.component';

describe('AprobacionesPageComponent', () => {
  const item = (patch: Partial<AprobacionVenta>): AprobacionVenta =>
    ({ tipo: 'DEVOLUCION', id: 3, ventaId: 7, numero: 'DC-1', solicitadoEn: null, ...patch }) as AprobacionVenta;

  it('sends each kind to its own command and link', () => {
    const ventas = jasmine.createSpyObj<VentaGestionService>('VentaGestionService',
      ['aprobaciones', 'aprobarDevolucion', 'rechazarDevolucion', 'aprobarMargenPedido', 'aprobarMargen', 'avanzarLiquidacion']);
    ventas.aprobaciones.and.returnValue(of([item({}), item({ tipo: 'MARGEN_PEDIDO', id: 5, ventaId: null })]));
    ventas.rechazarDevolucion.and.returnValue(of({}));
    ventas.aprobarMargenPedido.and.returnValue(of(undefined));
    TestBed.configureTestingModule({ providers: [{ provide: VentaGestionService, useValue: ventas }] });
    TestBed.overrideComponent(AprobacionesPageComponent, { set: { template: '', imports: [] } });
    const component = TestBed.createComponent(AprobacionesPageComponent).componentInstance;

    expect(component.rows().map(r => r.link)).toEqual([['/ventas/ventas', 7], ['/ventas/pedidos', 5]]);
    component.decide(item({}), false);
    expect(ventas.rechazarDevolucion).toHaveBeenCalledWith(7, 3);
    component.decide(item({ tipo: 'MARGEN_PEDIDO', id: 5, ventaId: null }), true);
    expect(ventas.aprobarMargenPedido).toHaveBeenCalledWith(5);
  });
});
