import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConformidadService } from './conformidad.service';

describe('ConformidadService', () => {
  it('sends the version, and the reason when rejecting', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(ConformidadService);
    const http = TestBed.inject(HttpTestingController);

    service.rechazar(4, 2, 'No se prestó').subscribe();

    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/conformidades/4/rechazar'));
    expect(req.request.body).toEqual({ version: 2, motivo: 'No se prestó' });
    req.flush({ exito: true, datos: {} });
    http.verify();
  });
});
