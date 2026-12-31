import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SincronizacionPendiente } from '@core/models';
import { SessionService, SincronizacionCompraService } from '@core/services';
import { SINCRONIZACION_UI } from '@core/constants';
import { SincronizacionesPageComponent } from './sincronizaciones-page.component';

const row: SincronizacionPendiente = {
  tipo: 'CUENTA_POR_PAGAR', destino: 'FINANZAS', id: 4, ordenId: 1, ordenNumero: 'OC-000001', facturaId: 2,
  documento: 'F-10', estado: 'FALLIDA', intentos: 3, ultimoError: 'sin respuesta', desde: '2026-12-30T10:00:00Z',
  proximoIntento: null,
};

describe('SincronizacionesPageComponent', () => {
  let api: jasmine.SpyObj<SincronizacionCompraService>;

  beforeEach(() => {
    api = jasmine.createSpyObj<SincronizacionCompraService>('SincronizacionCompraService', ['pendientes', 'reintentar']);
    api.pendientes.and.returnValue(of([row]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SincronizacionCompraService, useValue: api },
        { provide: SessionService, useValue: { can: () => true, canAny: () => true } },
      ],
    });
  });

  const create = () => {
    const fixture = TestBed.createComponent(SincronizacionesPageComponent);
    fixture.detectChanges();
    return fixture;
  };

  it('should show the document, its order and the last error', () => {
    const text = create().nativeElement.textContent;
    expect(text).toContain('F-10');
    expect(text).toContain('OC-000001');
    expect(text).toContain('sin respuesta');
  });

  it('should reload and say so when it was already resolved', () => {
    api.reintentar.and.returnValue(throwError(() => ({ status: 404 })));
    const component = create().componentInstance;
    api.pendientes.calls.reset();

    component.retry(row);

    expect(component.notice()?.text).toBe(SINCRONIZACION_UI.ALREADY_RESOLVED);
    expect(component.retrying.error()).toBeNull();
    expect(api.pendientes).toHaveBeenCalled();
  });

  it('should explain a service outage', () => {
    api.reintentar.and.returnValue(throwError(() => ({ status: 503 })));
    const component = create().componentInstance;

    component.retry(row);

    expect(component.retrying.error()).toBe(SINCRONIZACION_UI.UNAVAILABLE);
  });
});
