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
});
