import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PedidoVenta } from '@core/models';
import { PedidoVentaService, ProductoCacheService, SessionService } from '@core/services';
import { PedidoDetailPageComponent } from './pedido-detail-page.component';
import { draftOf } from './pedido-entrega-dialog.component';

const order = {
  id: 3, numero: 'PV-000001', estado: 'CONFIRMADO', apartado: 'APARTADA', reservaVenceEn: null, entregas: [],
  lineas: [{ id: 1, productoId: 11, factor: 1, unidadNombre: 'Unidad' }, { id: 2, productoId: 12, factor: 12, unidadNombre: 'Caja' }],
  avance: [{ lineaId: 1, pendiente: 10, apartada: 6 }, { lineaId: 2, pendiente: 0, apartada: null }],
} as unknown as PedidoVenta;

describe('PedidoDetailPageComponent', () => {
  let service: jasmine.SpyObj<PedidoVentaService>;

  function create(current: PedidoVenta = order): PedidoDetailPageComponent {
    service = jasmine.createSpyObj<PedidoVentaService>('PedidoVentaService', ['obtener', 'entregar', 'confirmar', 'cancelar', 'cerrar']);
    service.obtener.and.returnValue(of(current));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PedidoVentaService, useValue: service },
        { provide: SessionService, useValue: { can: () => true } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } },
      ],
    });
    TestBed.overrideComponent(PedidoDetailPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(PedidoDetailPageComponent).componentInstance;
  }

  it('offers what is reserved and skips lines with nothing pending', () => {
    expect(draftOf(order).map(l => [l.lineaId, l.cantidad, l.max])).toEqual([[1, 6, 10]]);
  });

  it('reuses the key when the same delivery is retried', () => {
    const component = create();
    service.entregar.and.returnValue(throwError(() => ({ status: 503, userMessage: 'x' })));
    component.deliver([{ lineaId: 1, cantidad: 6 }]);
    component.deliver([{ lineaId: 1, cantidad: 6 }]);
    const [first, second] = service.entregar.calls.allArgs();
    expect(first[1]).toBe(second[1]);
  });

  it('only cancels what has no sales and only closes what was partly delivered', () => {
    const untouched = create();
    expect(untouched.canCancel()).toBeTrue();
    expect(untouched.canClose()).toBeFalse();
    TestBed.resetTestingModule();
    const partial = create({ ...order, estado: 'PARCIAL', entregas: [{ estado: 'DESPACHADA', ventaId: 1 }] } as unknown as PedidoVenta);
    expect(partial.canCancel()).toBeFalse();
    expect(partial.canClose()).toBeTrue();
  });
});
