import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { MovimientoService } from './movimiento.service';

describe('MovimientoService', () => {
  it('should send the bulk move with its Idempotency-Key', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });

    TestBed.inject(MovimientoService).moverEnBloque({ ubicacionDestinoId: 9, loteId: 3 }, 'key-1').subscribe();

    const request = TestBed.inject(HttpTestingController).expectOne(API.BASE_URL + API.MOVIMIENTOS_BLOQUE);
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(request.request.body).toEqual({ ubicacionDestinoId: 9, loteId: 3 });
  });
});
