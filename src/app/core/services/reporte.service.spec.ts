import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants/api.constants';
import { ReporteService } from './reporte.service';

describe('ReporteService', () => {
  let service: ReporteService;
  let http: HttpTestingController;
  const jobs = `${API.BASE_URL}/api/v1/reportes/trabajos`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ReporteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should send the idempotency key with the job request', () => {
    service.solicitar({ reporte: 'existencias', formato: 'PDF', parametros: {} }, 'clave-1').subscribe();

    const request = http.expectOne(jobs);

    expect(request.request.headers.get('Idempotency-Key')).toBe('clave-1');
    request.flush({ exito: true, datos: { id: 1 } });
  });

  it('should page the jobs', () => {
    service.trabajos(2, 10).subscribe();

    const request = http.expectOne(r => r.url === jobs);

    expect(request.request.params.toString()).toBe('pagina=2&tamano=10');
    request.flush({ exito: true, datos: { contenido: [], pagina: 2, tamano: 10, total: 0 } });
  });

  it('should download the file as a blob', () => {
    service.archivo(7).subscribe();

    const request = http.expectOne(`${jobs}/7/archivo`);

    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
  });
});
