import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { errorInterceptor } from '@core/interceptors';
import { EtiquetaService } from './etiqueta.service';
import { StructureService } from './structure.service';

describe('StructureService', () => {
  let http: HttpTestingController;
  let service: StructureService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(StructureService);
  });

  afterEach(() => http.verify());

  it('simulates a generation without Idempotency-Key and flags it as simulated', () => {
    service.simulate(1, { niveles: [{ tipo: 'ZONA', cantidad: 2 }] }).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/estructura/bodegas/1/generaciones'));
    expect(req.request.headers.has('Idempotency-Key')).toBeFalse();
    expect(req.request.body.simular).toBeTrue();
  });

  it('sends the Idempotency-Key when generating for real', () => {
    service.generate(1, { niveles: [{ tipo: 'ZONA', cantidad: 2 }] }, 'k1').subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/estructura/bodegas/1/generaciones'));
    expect(req.request.headers.get('Idempotency-Key')).toBe('k1');
    expect(req.request.body.simular).toBeFalse();
  });

  it('asks for the tree with the inactive flag and the node locations with descendants', () => {
    service.tree(3, true).subscribe();
    service.locations(9, false).subscribe();
    const tree = http.expectOne(r => r.url.endsWith('/api/v1/estructura/bodegas/3/arbol'));
    expect(tree.request.params.get('incluirInactivos')).toBe('true');
    const locations = http.expectOne(r => r.url.endsWith('/api/v1/estructura/nodos/9/ubicaciones'));
    expect(locations.request.params.get('descendientes')).toBe('false');
  });

  it('patches a node with its version and deactivates with DELETE', () => {
    service.updateNode(4, { version: 2, nombre: 'Pasillo' }).subscribe();
    service.deactivateNode(4).subscribe();
    expect(http.expectOne(r => r.method === 'PATCH' && r.url.endsWith('/nodos/4')).request.body.version).toBe(2);
    expect(http.expectOne(r => r.method === 'DELETE' && r.url.endsWith('/nodos/4')).request.method).toBe('DELETE');
  });
});

describe('EtiquetaService node labels', () => {
  let http: HttpTestingController;
  let labels: EtiquetaService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    labels = TestBed.inject(EtiquetaService);
  });

  afterEach(() => http.verify());

  it('requests the chosen symbology for nodes and omits it by default', () => {
    labels.nodo(5, 'n').preview('QR').subscribe();
    labels.nodo(5, 'n').png().subscribe();
    expect(http.expectOne(r => r.url.endsWith('/etiquetas/nodos/5/svg')).request.params.get('simbologia')).toBe('QR');
    expect(http.expectOne(r => r.url.endsWith('/etiquetas/nodos/5/png')).request.params.has('simbologia')).toBeFalse();
  });

  it('offers both symbologies on container, location and node labels', () => {
    expect(labels.contenedor(1, 'c').symbologies).toEqual(['CODE_128', 'QR']);
    expect(labels.ubicacion(1, 'u').symbologies).toEqual(['CODE_128', 'QR']);
    expect(labels.nodo(1, 'n').symbologies).toEqual(['CODE_128', 'QR']);
  });

  it('posts the batch selection and returns the ZPL as a blob', done => {
    labels.batchZpl({ raizNodoId: 8, simbologia: 'QR' }).subscribe(blob => {
      expect(blob.type).toBe('text/plain');
      done();
    });
    const req = http.expectOne(r => r.url.endsWith('/api/v1/etiquetas/lotes/zpl'));
    expect(req.request.body.raizNodoId).toBe(8);
    req.flush('^XA^XZ');
  });

  it('surfaces the server message when the batch is rejected', done => {
    spyOn(console, 'error');
    labels.batchZpl({ raizNodoId: 8 }).subscribe({
      error: err => { expect(err.userMessage).toBe('Tope superado'); done(); },
    });
    http.expectOne(r => r.url.endsWith('/lotes/zpl')).flush(JSON.stringify({ mensaje: 'Tope superado' }), { status: 400, statusText: 'Bad Request' });
  });
});
