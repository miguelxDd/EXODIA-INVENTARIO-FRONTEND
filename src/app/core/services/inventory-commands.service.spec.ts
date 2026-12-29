import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AjusteService } from './ajuste.service';
import { ConteoFisicoService } from './conteo-fisico.service';
import { EtiquetaService } from './etiqueta.service';
import { PickingService } from './picking.service';
import { RecepcionService } from './recepcion.service';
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

  it('approves and rejects an adjustment with its version', () => {
    const adjustments = TestBed.inject(AjusteService);
    adjustments.aprobar(7, 0).subscribe();
    const approve = http.expectOne(r => r.url.endsWith('/api/v1/ajustes/7/aprobar')).request;
    expect(approve.method).toBe('PATCH');
    expect(approve.body).toEqual({ version: 0 });
    adjustments.rechazar(7, 1, 'Conteo mal hecho').subscribe();
    const reject = http.expectOne(r => r.url.endsWith('/api/v1/ajustes/7/rechazar')).request;
    expect(reject.body).toEqual({ version: 1, motivo: 'Conteo mal hecho' });
  });

  it('picks a line with its Idempotency-Key and closes an order with the reason', () => {
    const picking = TestBed.inject(PickingService);
    picking.surtir(5, 9, { contenedorId: 3, cantidad: 2 }, 'p1').subscribe();
    const pick = http.expectOne(r => r.url.endsWith('/api/v1/picking/5/lineas/9/surtidos'));
    expect(pick.request.headers.get('Idempotency-Key')).toBe('p1');
    expect(pick.request.body).toEqual({ contenedorId: 3, cantidad: 2 });
    picking.cerrar(5, 'Sin existencias').subscribe();
    const close = http.expectOne(r => r.url.endsWith('/api/v1/picking/5/cerrar'));
    expect(close.request.method).toBe('PATCH');
    expect(close.request.body).toEqual({ motivo: 'Sin existencias' });
  });

  it('closes a transfer with shortages under an Idempotency-Key', () => {
    TestBed.inject(TransferenciaService).cerrarConFaltantes(4, { motivo: 'Se perdió en ruta' }, 'x1').subscribe();
    const request = http.expectOne(r => r.url.endsWith('/api/v1/transferencias/4/cierre-forzado')).request;
    expect(request.method).toBe('PATCH');
    expect(request.headers.get('Idempotency-Key')).toBe('x1');
  });

  it('puts away a whole receipt under an Idempotency-Key', () => {
    TestBed.inject(RecepcionService).ubicarTodo(8, 3, 'u1').subscribe();
    const request = http.expectOne(r => r.url.endsWith('/api/v1/movimientos/lotes')).request;
    expect(request.headers.get('Idempotency-Key')).toBe('u1');
    expect(request.body).toEqual({ recepcionId: 8, ubicacionDestinoId: 3 });
  });

  it('creates a scope count under an Idempotency-Key', () => {
    TestBed.inject(ConteoFisicoService).crearPorAlcance({ tipo: 'ESTANTE', id: 4, ciego: true }, 'k1').subscribe();
    const request = http.expectOne(r => r.url.endsWith('/api/v1/conteos/por-alcance')).request;
    expect(request.headers.get('Idempotency-Key')).toBe('k1');
    expect(request.body).toEqual({ tipo: 'ESTANTE', id: 4, ciego: true });
  });

  it('builds label sources per kind and format', () => {
    const labels = TestBed.inject(EtiquetaService);
    labels.contenedor(7, 'c').png().subscribe();
    labels.ubicacion(3, 'u').preview().subscribe();
    http.expectOne(r => r.url.endsWith('/api/v1/etiquetas/contenedores/7/png')).flush(new Blob());
    http.expectOne(r => r.url.endsWith('/api/v1/etiquetas/ubicaciones/3/svg')).flush(new Blob());
  });
});
