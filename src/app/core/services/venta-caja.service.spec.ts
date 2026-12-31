import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { VentaCajaService } from './venta-caja.service';

describe('VentaCajaService', () => {
  let service: VentaCajaService;
  let http: HttpTestingController;
  const ok = (data: unknown) => ({ success: true, data });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(VentaCajaService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('registers a payment with its idempotency key', () => {
    service.cobrar(7, { forma: 'EFECTIVO', importe: 5 }, 'clave-1').subscribe();
    const call = http.expectOne(r => r.urlWithParams.endsWith('/api/v1/ventas/7/cobros'));
    expect(call.request.headers.get('Idempotency-Key')).toBe('clave-1');
    call.flush(ok({ cobros: [] }));
  });

  it('offers as origin only active accounts that hold money', () => {
    let names: string[] = [];
    service.cuentasOrigen().subscribe(list => names = list.map(a => a.nombre));
    http.expectOne(r => r.urlWithParams.endsWith('/api/v1/tesoreria/cuentas')).flush(ok([
      { id: 1, nombre: 'Banco', tipo: 'BANCO', activa: true },
      { id: 2, nombre: 'Adquirente', tipo: 'ADQUIRENTE', activa: true },
      { id: 3, nombre: 'Cerrada', tipo: 'BANCO', activa: false },
    ]));
    expect(names).toEqual(['Banco']);
  });
});
