import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { VentaGestionService } from './venta-gestion.service';

describe('VentaGestionService', () => {
  let service: VentaGestionService;
  let http: HttpTestingController;
  const ok = { datos: [] };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(VentaGestionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('updates a commission rule with its version', () => {
    service.actualizarRegla(3, 2, {} as never).subscribe();
    const call = http.expectOne(r => r.urlWithParams.endsWith('/api/v1/ventas/comisiones/reglas/3?version=2'));
    expect(call.request.method).toBe('PUT');
    call.flush(ok);
  });

  it('lists the sellers from Ventas', () => {
    service.vendedores().subscribe();
    http.expectOne(r => r.urlWithParams.endsWith('/api/v1/ventas/vendedores')).flush(ok);
  });

  it('asks the cash reconciliation for a range', () => {
    service.conciliacionCaja('2026-12-01', '2026-12-30').subscribe();
    http.expectOne(r => r.urlWithParams.endsWith('/api/v1/ventas/conciliacion/caja?desde=2026-12-01&hasta=2026-12-30')).flush(ok);
  });
});
