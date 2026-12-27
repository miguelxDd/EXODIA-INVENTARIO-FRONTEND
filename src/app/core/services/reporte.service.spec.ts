import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants/api.constants';
import { ReporteService } from './reporte.service';

describe('ReporteService', () => {
  let service: ReporteService;
  let http: HttpTestingController;
  const jobs = `${API.BASE_URL}/api/v1/reportes/trabajos`;
  const templates = `${API.BASE_URL}/api/v1/reportes/plantillas`;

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

  it('should ask for the company template without a report and for a report with its code', () => {
    service.plantilla(null).subscribe();
    service.plantilla('kardex').subscribe();

    const [company, report] = http.match(r => r.url === templates);

    expect(company.request.params.has('reporte')).toBeFalse();
    expect(report.request.params.get('reporte')).toBe('kardex');
    company.flush({ exito: true, datos: {} });
    report.flush({ exito: true, datos: {} });
  });

  it('should restore the company scope without query when there is no version', () => {
    service.restablecerPlantilla(null, null).subscribe();

    http.expectOne(templates).flush(null, { status: 204, statusText: 'No Content' });
  });

  it('should restore the inheritance of a report scope with the version it read', () => {
    service.restablecerPlantilla('registro-control-inventarios', 3).subscribe();

    const request = http.expectOne(`${templates}?reporte=registro-control-inventarios&version=3`);

    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('should send the preview body with its format and read a blob', () => {
    service.vistaPrevia({ reporte: 'kardex', version: null } as never, 'XLSX').subscribe();

    const request = http.expectOne(`${templates}/vista-previa`);

    expect(request.request.body).toEqual({ reporte: 'kardex', version: null, formato: 'XLSX' });
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
  });
});
