import { fakeAsync, TestBed, tick, discardPeriodicTasks } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TrabajoReporte, TrabajoReportePagina } from '@core/models';
import { ProductoCacheService, ReporteService, WarehouseCacheService } from '@core/services';
import { POLL_MS, ReportesTrabajosPageComponent } from './reportes-trabajos-page.component';

const job = (estado: TrabajoReporte['estado']): TrabajoReporte => ({
  id: 1, reporte: 'existencias', formato: 'PDF', parametros: {}, estado, mensaje: null, advertencias: [], filas: null,
  archivo: null, disponible: estado === 'LISTO', usuarioId: 1, creadoEn: '2026-12-26T10:00:00Z', terminadoEn: null,
  expiraEn: null,
});
const page = (estado: TrabajoReporte['estado']): TrabajoReportePagina => ({ contenido: [job(estado)], pagina: 0, tamano: 10, total: 1 });

describe('ReportesTrabajosPageComponent', () => {
  let service: jasmine.SpyObj<ReporteService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<ReporteService>('ReporteService', ['catalogo', 'trabajos', 'solicitar', 'archivo']);
    service.catalogo.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ReporteService, useValue: service },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined, entries: () => new Map() } },
        { provide: WarehouseCacheService, useValue: { loadBodegas: () => undefined, bodegaById: () => new Map(), bodegasLoading: () => false } },
      ],
    });
  });

  it('should poll while a job is in progress and stop when it finishes', fakeAsync(() => {
    service.trabajos.and.returnValues(of(page('GENERANDO')), of(page('LISTO')));

    TestBed.createComponent(ReportesTrabajosPageComponent);
    tick(POLL_MS);
    tick(POLL_MS * 3);

    expect(service.trabajos).toHaveBeenCalledTimes(2);
    discardPeriodicTasks();
  }));

  it('should retry a failed job with a new idempotency key', () => {
    service.trabajos.and.returnValue(of(page('FALLIDO')));
    service.solicitar.and.returnValue(of(job('EN_COLA')));
    const component = TestBed.createComponent(ReportesTrabajosPageComponent).componentInstance;

    component.retry(job('FALLIDO'));
    component.retry(job('FALLIDO'));

    const [first, second] = service.solicitar.calls.allArgs().map(args => args[1]);
    expect(first).not.toBe(second);
  });
});
