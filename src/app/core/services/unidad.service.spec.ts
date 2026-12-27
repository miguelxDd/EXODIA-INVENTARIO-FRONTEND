import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PresentacionService } from './presentacion.service';
import { UnidadService } from './unidad.service';

describe('Unit services', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('should create a unit with its Idempotency-Key and update it with the version', () => {
    const body = { codigo: 'LB', nombre: 'Libra', abreviatura: 'lb', estandar: 'LIBRA', magnitud: null,
      factorReferencia: null, decimales: null, codigoMh: null };
    const service = TestBed.inject(UnidadService);
    service.crear(body, 'key-1').subscribe();
    const post = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/unidades'));
    expect(post.request.headers.get('Idempotency-Key')).toBe('key-1');
    post.flush({ exito: true, datos: {} });

    service.actualizar(4, 2, body).subscribe();
    const put = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/api/v1/unidades/4'));
    expect(put.request.params.get('version')).toBe('2');
    put.flush({ exito: true, datos: {} });
  });

  it('should ask the conversion of a product with only the chosen option', () => {
    TestBed.inject(PresentacionService).convertir(7, 2, { presentacionId: 5 }).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/productos/7/conversion'));
    expect(req.request.params.get('presentacionId')).toBe('5');
    expect(req.request.params.has('unidadId')).toBeFalse();
    req.flush({ exito: true, datos: {} });
  });
});
