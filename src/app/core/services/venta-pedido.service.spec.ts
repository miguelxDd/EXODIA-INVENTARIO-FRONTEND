import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PedidoVentaService } from './venta-pedido.service';

describe('PedidoVentaService', () => {
  let service: PedidoVentaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PedidoVentaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('delivers with the idempotency key, and without lines to finish a draft', () => {
    service.entregar(3, 'k', [{ lineaId: 1, cantidad: 2 }]).subscribe();
    const chosen = http.expectOne(r => r.url.endsWith('/api/v1/ventas/pedidos/3/venta'));
    expect(chosen.request.headers.get('Idempotency-Key')).toBe('k');
    expect(chosen.request.body).toEqual({ lineas: [{ lineaId: 1, cantidad: 2 }] });
    chosen.flush({ datos: {} });
    service.entregar(3, 'k2').subscribe();
    const finish = http.expectOne(r => r.url.endsWith('/api/v1/ventas/pedidos/3/venta'));
    expect(finish.request.body).toEqual({});
    finish.flush({ datos: {} });
  });

  it('sends the reason when cancelling and the version when editing', () => {
    service.cancelar(3, 'ya no lo quiere').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/pedidos/3/cancelar')).request.body).toEqual({ motivo: 'ya no lo quiere' });
    service.actualizar(3, 4, {} as never).subscribe();
    expect(http.expectOne(r => r.url.endsWith('/pedidos/3')).request.params.get('version')).toBe('4');
    http.match(() => true);
  });
});
