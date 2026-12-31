import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrdenCompraService } from './orden-compra.service';

describe('OrdenCompraService', () => {
  let http: HttpTestingController;
  let service: OrdenCompraService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(OrdenCompraService);
  });
  afterEach(() => http.verify());

  it('should send Idempotency-Key when creating an order', () => {
    service.crear({ proveedorId: 1, bodegaDestinoId: 1, fechaEmision: '2026-12-01', fechaEntregaEsperada: null, observaciones: null, lineas: [] }, 'k-1').subscribe();
    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/ordenes-compra'));
    expect(req.request.headers.get('Idempotency-Key')).toBe('k-1');
    req.flush({ exito: true, datos: {} });
  });

  it('should send version as query param when updating', () => {
    service.actualizar(4, 2, { proveedorId: 1, bodegaDestinoId: 1, fechaEmision: '2026-12-01', fechaEntregaEsperada: null, observaciones: null, lineas: [] }).subscribe();
    const req = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/api/v1/ordenes-compra/4'));
    expect(req.request.params.get('version')).toBe('2');
    req.flush({ exito: true, datos: {} });
  });

  it('should ask to resolve the pending receipts of an order', () => {
    service.reintentar(4).subscribe();
    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/ordenes-compra/4/recepciones-pendientes/reintentar'));
    req.flush({ exito: true, datos: [] });
  });

  it('should sign and send with the version on screen', () => {
    for (const action of ['aprobar', 'enviar'] as const) {
      service[action](4, 3).subscribe();
      const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith(`/api/v1/ordenes-compra/4/${action}`));
      expect(req.request.body).toEqual({ version: 3 });
      req.flush({ exito: true, datos: {} });
    }
  });

  it('should send the reason when cancelling', () => {
    service.cancelar(4, 'Ya no se necesita').subscribe();
    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/ordenes-compra/4/cancelar'));
    expect(req.request.body).toEqual({ motivo: 'Ya no se necesita' });
    req.flush({ exito: true, datos: {} });
  });

  it('should read the history of an order', () => {
    service.historial(4).subscribe();
    http.expectOne(r => r.method === 'GET' && r.url.endsWith('/api/v1/ordenes-compra/4/historial'))
      .flush({ exito: true, datos: [] });
  });

  it('should save the segregation policy with its version', () => {
    const policy = { solicitanteNoAdjudica: true, cotizadorNoAdjudica: false, cotizadorNoAprueba: true,
      aprobadorSolicitudNoAprueba: false, version: 2 };
    service.guardarSegregacion(policy).subscribe();
    const req = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/api/v1/politica-compras/segregacion'));
    expect(req.request.body).toEqual(policy);
    req.flush({ exito: true, datos: policy });
  });

  it('should omit empty filters when listing', () => {
    service.listar({ estado: 'APROBADA', proveedorId: null }).subscribe();
    const req = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/api/v1/ordenes-compra'));
    expect(req.request.params.get('estado')).toBe('APROBADA');
    expect(req.request.params.has('proveedorId')).toBeFalse();
    req.flush({ exito: true, datos: { contenido: [], pagina: 0, tamano: 20, total: 0 } });
  });
});
