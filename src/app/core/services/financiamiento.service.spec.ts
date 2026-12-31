import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FinanciamientoService } from './financiamiento.service';

describe('FinanciamientoService', () => {
  it('sends the idempotency key when money moves', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(FinanciamientoService).mover(5, 'desembolso', {}, 'k').subscribe();
    const request = http.expectOne(r => r.url.endsWith('/contratos/5/desembolso')).request;
    expect(request.headers.get('Idempotency-Key')).toBe('k');
    http.verify();
  });
});
