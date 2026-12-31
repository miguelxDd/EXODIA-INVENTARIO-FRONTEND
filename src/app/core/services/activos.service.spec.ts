import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivosService } from './activos.service';

describe('ActivosService', () => {
  let service: ActivosService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ActivosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('registers with an idempotency key', () => {
    service.registrar({ nombre: 'Servidor' }, 'k').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/api/v1/activos')).request.headers.get('Idempotency-Key')).toBe('k');
  });

  it('posts each command to its own route', () => {
    service.comando(3, 'bajas', {}).subscribe();
    expect(http.expectOne(r => r.url.endsWith('/activos/3/bajas')).request.method).toBe('POST');
  });
});
