import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { MaximoMinimoService } from './maximo-minimo.service';

describe('MaximoMinimoService', () => {
  let service: MaximoMinimoService;
  let http: HttpTestingController;
  const url = API.BASE_URL + API.MAXIMOS_MINIMOS;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(MaximoMinimoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should re-read the filtered rules through query parameters', () => {
    service.recalcular(1, 7).subscribe();

    expect(http.expectOne(`${url}/recalculo?bodegaId=1&productoId=7`).request.method).toBe('POST');
  });

  it('should deactivate with its own route', () => {
    service.desactivar(3).subscribe();

    expect(http.expectOne(`${url}/3/desactivar`).request.method).toBe('DELETE');
  });
});
