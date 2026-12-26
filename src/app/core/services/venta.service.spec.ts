import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { VentaService } from './venta.service';

describe('VentaService', () => {
  let service: VentaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(VentaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with filters and omits empty ones', () => {
    service.listar({ estado: 'BORRADOR', clienteId: null, q: ' VE-1 ', pagina: 1 }).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/ventas'));
    expect(req.request.params.get('estado')).toBe('BORRADOR');
    expect(req.request.params.has('clienteId')).toBeFalse();
    expect(req.request.params.get('q')).toBe('VE-1');
    expect(req.request.params.get('pagina')).toBe('1');
    req.flush({ datos: { contenido: [], total: 0 } });
  });

  it('sends the idempotency key on create and actions', () => {
    service.crear({} as never, 'k1').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/api/v1/ventas')).request.headers.get('Idempotency-Key')).toBe('k1');
    service.ejecutar(5, 'despachar', 'k2').subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/ventas/5/despachar'));
    expect(req.request.headers.get('Idempotency-Key')).toBe('k2');
  });

  it('sends the version when updating', () => {
    service.actualizar(5, 3, {} as never).subscribe();
    expect(http.expectOne(r => r.url.endsWith('/api/v1/ventas/5')).request.params.get('version')).toBe('3');
  });

  it('asks for the data that preloads a line, skipping what is not chosen yet', () => {
    service.preparacion({ productoId: 2, bodegaId: 1, clienteId: null, tipoDocumento: '03' }).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/ventas/preparacion-linea'));
    expect(req.request.params.get('productoId')).toBe('2');
    expect(req.request.params.get('bodegaId')).toBe('1');
    expect(req.request.params.has('clienteId')).toBeFalse();
  });

  it('creates a price with an idempotency key', () => {
    service.crearPrecio({ productoId: 2, precio: 1, incluyeIva: true, vigenteDesde: '2026-01-01', vigenteHasta: null }, 'p1')
      .subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/ventas/precios'));
    expect(req.request.headers.get('Idempotency-Key')).toBe('p1');
  });

  it('deletes a price with its version', () => {
    service.eliminarPrecio(4, 2).subscribe();
    expect(http.expectOne(r => r.url.endsWith('/api/v1/ventas/precios/4?version=2')).request.method).toBe('DELETE');
  });
});
