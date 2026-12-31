import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TributacionService } from './tributacion.service';

describe('TributacionService', () => {
  let service: TributacionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TributacionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks for the frozen book of a settlement version', () => {
    service.libro('compras', '2026-12', 4).subscribe();
    const request = http.expectOne(r => r.url.endsWith('/tributacion/libros/compras')).request;
    expect(request.params.get('liquidacionId')).toBe('4');
  });

  it('sends the idempotency key with a new policy version', () => {
    service.crearPolitica({ codigo: 'IVA', tasa: 0.13, montoMinimo: null, vigenteDesde: '2027-01-01' }, 'k').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/politicas')).request.headers.get('Idempotency-Key')).toBe('k');
  });
});
