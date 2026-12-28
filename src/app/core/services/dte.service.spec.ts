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

  it('should fetch the pdf as a blob', () => {
    service.pdf('abc').subscribe();
    const req = http.expectOne(`${API.BASE_URL}${API.DTE}/abc/pdf`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob());
  });

  it('should fetch the qr as svg', () => {
    service.qr('abc').subscribe();
    const req = http.expectOne(r => r.url === `${API.BASE_URL}${API.DTE}/abc/qr`);
    expect(req.request.params.get('formato')).toBe('svg');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob());
  });

  it('should read the public consult link from Facturación', () => {
    let link = '';
    service.publicLink('abc').subscribe(value => (link = value));
    http.expectOne(`${API.BASE_URL}${API.DTE}/abc/consulta`).flush({ exito: true, datos: { enlace: 'https://consulta/x?codGen=abc' } });
    expect(link).toBe('https://consulta/x?codGen=abc');
  });

  it('should send the branch filter', () => {
    service.list(0, 20, { sucursalId: 4 }).subscribe();
    const req = http.expectOne(r => r.url === `${API.BASE_URL}${API.DTE}`);
    expect(req.request.params.get('sucursalId')).toBe('4');
    req.flush({ exito: true, mensaje: '', datos: { contenido: [] }, timestamp: '' });
  });
});
