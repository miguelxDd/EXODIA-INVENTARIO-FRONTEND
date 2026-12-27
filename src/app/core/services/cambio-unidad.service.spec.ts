import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { CrearCambioRequest } from '@core/models';
import { CambioUnidadService } from './cambio-unidad.service';

const url = (path: string) => `${API.BASE_URL}${path}`;

describe('CambioUnidadService', () => {
  let service: CambioUnidadService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CambioUnidadService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should simulate without creating anything', () => {
    service.simular(2, { unidadNuevaId: 5 }).subscribe();
    const call = http.expectOne(url('/api/v1/productos/2/cambios-unidad/simulacion'));
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({ unidadNuevaId: 5 });
    expect(call.request.headers.has('Idempotency-Key')).toBeFalse();
    call.flush({ exito: true, datos: {} });
  });

  it('should create the change with its idempotency key', () => {
    service.crear(2, { unidadNuevaId: 5 } as CrearCambioRequest, 'key-1').subscribe();
    const call = http.expectOne(url('/api/v1/productos/2/cambios-unidad'));
    expect(call.request.headers.get('Idempotency-Key')).toBe('key-1');
    call.flush({ exito: true, datos: {} });
  });

  it('should resume and cancel by change id', () => {
    service.reanudar('abc').subscribe();
    service.cancelar('abc').subscribe();
    http.expectOne(url('/api/v1/cambios-unidad/abc/reanudar')).flush({ exito: true, datos: {} });
    http.expectOne(url('/api/v1/cambios-unidad/abc/cancelar')).flush({ exito: true, datos: {} });
  });

  it('should read the document number from Inventory', () => {
    let number: string | null | undefined;
    service.numeroInventario('abc').subscribe(value => (number = value));
    http.expectOne(url('/api/v1/inventario/cambios-unidad/abc')).flush({ exito: true, datos: { numero: 'CU-000001' } });
    expect(number).toBe('CU-000001');
  });
});
