import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { DteService } from './dte.service';

describe('DteService', () => {
  let service: DteService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should request the page with pagina and tamanio params', () => {
    service.list(2, 20).subscribe();
    const req = http.expectOne(r => r.url === `${API.BASE_URL}${API.DTE}`);
    expect(req.request.params.get('pagina')).toBe('2');
    expect(req.request.params.get('tamanio')).toBe('20');
    req.flush({ exito: true, mensaje: '', datos: { contenido: [] }, timestamp: '' });
  });

  it('should post to the reconcile endpoint of the generation code', () => {
    service.reconcile('abc').subscribe();
    const req = http.expectOne(`${API.BASE_URL}${API.DTE}/abc/conciliar`);
    expect(req.request.method).toBe('POST');
    req.flush({ exito: true, mensaje: '', datos: {}, timestamp: '' });
  });
});
