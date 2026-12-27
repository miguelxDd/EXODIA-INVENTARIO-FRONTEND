import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PromocionService } from './promocion.service';

describe('PromocionService', () => {
  let service: PromocionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PromocionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with the filters', () => {
    service.listar({ tipo: 'NXM', q: ' dos ' }).subscribe();
    const request = http.expectOne(r => r.url.endsWith('/api/v1/ventas/promociones'));
    expect(request.request.params.get('tipo')).toBe('NXM');
    expect(request.request.params.get('q')).toBe('dos');
    expect(request.request.params.has('activa')).toBeFalse();
    request.flush({ datos: { contenido: [], total: 0 } });
  });

  it('creates with an idempotency key and changes the state with the version', () => {
    service.crear({} as never, 'clave-1').subscribe();
    const create = http.expectOne(r => r.url.endsWith('/api/v1/ventas/promociones'));
    expect(create.request.headers.get('Idempotency-Key')).toBe('clave-1');
    create.flush({ datos: {} });

    service.cambiarEstado(3, 2, false).subscribe();
    const state = http.expectOne(r => r.url.endsWith('/api/v1/ventas/promociones/3/estado'));
    expect(state.request.method).toBe('PATCH');
    expect(state.request.body).toEqual({ activa: false, version: 2 });
    state.flush({ datos: {} });
  });
});
