import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EtiquetaService } from './etiqueta.service';

describe('EtiquetaService', () => {
  let service: EtiquetaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(EtiquetaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the template with its symbology and offers SSCC only for containers', () => {
    const source = service.contenedor(3, 'c');
    expect(source.templates?.map(t => t.value)).toEqual(['lote-gs1', 'logistica-gs1']);
    expect(service.lote(3, 'l').templates?.map(t => t.value)).toEqual(['lote-gs1']);
    expect(service.ubicacion(3, 'u').symbologies).toEqual(['CODE_128', 'QR']);

    source.zpl!('GS1_128', 'logistica-gs1').subscribe();
    const request = http.expectOne(r => r.url.endsWith('/etiquetas/contenedores/3/zpl'));
    expect(request.request.params.get('simbologia')).toBe('GS1_128');
    expect(request.request.params.get('plantilla')).toBe('logistica-gs1');
    request.flush(new Blob());
  });

  it('omits the template of a standard label', () => {
    service.lote(5, 'l').preview('ITF_14', null).subscribe();
    const request = http.expectOne(r => r.url.endsWith('/etiquetas/lotes/5/svg'));
    expect(request.request.params.has('plantilla')).toBeFalse();
    request.flush(new Blob());
  });
});
