import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductoService } from './producto.service';
import { TerceroService } from './tercero.service';

describe('Catalogo services', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('should send Idempotency-Key when creating a product', () => {
    const body = { sku: 'A', nombre: 'A', unidadBaseId: 1, manejaLote: false, manejaVencimiento: false, tratamientoIva: 'GRAVADO' as const };
    TestBed.inject(ProductoService).crear(body, 'key-1').subscribe();
    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/productos'));
    expect(req.request.headers.get('Idempotency-Key')).toBe('key-1');
    req.flush({ exito: true, datos: {} });
  });

  it('should send version as query param when updating a product', () => {
    const body = { sku: 'A', nombre: 'A', unidadBaseId: 1, manejaLote: false, manejaVencimiento: false, tratamientoIva: 'GRAVADO' as const };
    TestBed.inject(ProductoService).actualizar(5, 3, body).subscribe();
    const req = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/api/v1/productos/5'));
    expect(req.request.params.get('version')).toBe('3');
    req.flush({ exito: true, datos: {} });
  });

  it('should patch state with version and filter by role', () => {
    const service = TestBed.inject(TerceroService);
    service.cambiarEstado(2, false, 1).subscribe();
    const patch = http.expectOne(r => r.method === 'PATCH' && r.url.endsWith('/api/v1/terceros/2/estado'));
    expect(patch.request.body).toEqual({ activo: false, version: 1 });
    patch.flush({ exito: true, datos: {} });

    service.listar({ rol: 'CLIENTE', texto: 'ab' }).subscribe();
    const list = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/api/v1/terceros'));
    expect(list.request.params.get('rol')).toBe('CLIENTE');
    expect(list.request.params.get('activo')).toBe('true');
    list.flush({ exito: true, datos: { contenido: [], pagina: 0, tamano: 20, total: 0 } });
  });

  it('should look a product up by barcode or SKU with the code escaped', () => {
    TestBed.inject(ProductoService).porCodigo('A B 1').subscribe();
    const req = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/api/v1/productos/por-codigo/A%20B%201'));
    req.flush({ exito: true, datos: {} });
  });

  it('should send as a parameter a code that cannot travel in the path', () => {
    TestBed.inject(ProductoService).porCodigo('A/B').subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/productos/por-codigo'));
    expect(req.request.params.get('codigo')).toBe('A/B');
    req.flush({ exito: true, datos: {} });
  });
});
