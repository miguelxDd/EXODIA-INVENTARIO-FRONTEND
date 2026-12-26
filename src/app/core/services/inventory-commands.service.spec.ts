import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AjusteService } from './ajuste.service';
import { ConteoFisicoService } from './conteo-fisico.service';
import { EtiquetaService } from './etiqueta.service';
import { TransferenciaService } from './transferencia.service';

describe('Inventory commands', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends Idempotency-Key when creating adjustments, transfers and counts', () => {
    TestBed.inject(AjusteService).crear({} as never, 'a1').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/api/v1/ajustes')).request.headers.get('Idempotency-Key')).toBe('a1');
    TestBed.inject(TransferenciaService).crear({} as never, 't1').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/api/v1/transferencias')).request.headers.get('Idempotency-Key')).toBe('t1');
    TestBed.inject(ConteoFisicoService).crear({} as never, 'c1').subscribe();
    expect(http.expectOne(r => r.url.endsWith('/api/v1/conteos')).request.headers.get('Idempotency-Key')).toBe('c1');
  });

  it('builds label sources per kind and format', () => {
    const labels = TestBed.inject(EtiquetaService);
    labels.contenedor(7, 'c').png().subscribe();
    labels.ubicacion(3, 'u').preview().subscribe();
    http.expectOne(r => r.url.endsWith('/api/v1/etiquetas/contenedores/7/png')).flush(new Blob());
    http.expectOne(r => r.url.endsWith('/api/v1/etiquetas/ubicaciones/3/svg')).flush(new Blob());
  });
});
