import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ContabilidadService } from './contabilidad.service';

describe('ContabilidadService', () => {
  let service: ContabilidadService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ContabilidadService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the idempotency key when creating and reversing an entry', () => {
    service.crearPartida({ libroId: 1, fechaContable: '2026-12-30', tipo: 'DIARIO', concepto: 'x', referencia: null, lineas: [] }, 'k1')
      .subscribe();
    service.revertirPartida(4, '2026-12-30', 'error', 'k2').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/partidas')).request.headers.get('Idempotency-Key')).toBe('k1');
    expect(http.expectOne(r => r.url.endsWith('/partidas/4/revertir')).request.headers.get('Idempotency-Key')).toBe('k2');
  });

  it('omits the empty filters of the ledger queries', () => {
    service.balanza(1, '2026-12-31', '').subscribe();
    const request = http.expectOne(r => r.url.endsWith('/consultas/balanza')).request;
    expect(request.params.has('desde')).toBeFalse();
    expect(request.params.get('libroId')).toBe('1');
  });

  it('uses one path per dimension type', () => {
    service.dimensiones('CENTRO_COSTO').subscribe();
    service.dimensiones('PROYECTO').subscribe();
    http.expectOne(r => r.url.endsWith('/centros-costo'));
    http.expectOne(r => r.url.endsWith('/proyectos'));
  });
});
