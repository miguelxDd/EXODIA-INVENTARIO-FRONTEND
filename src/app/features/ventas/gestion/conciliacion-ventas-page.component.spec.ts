import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { VENTAS_CONCILIACION_UI } from '@core/constants';
import { ConciliacionVentas } from '@core/models';
import { VentaCajaService, VentaGestionService } from '@core/services';
import { of, throwError } from 'rxjs';
import { ConciliacionVentasPageComponent } from './conciliacion-ventas-page.component';

describe('ConciliacionVentasPageComponent', () => {
  const data = {
    resumen: [{ tipo: 'DTE_RECHAZADO', gravedad: 'INCIDENCIA', cantidad: 1, importe: 5 }],
    diferencias: [
      { tipo: 'DTE_RECHAZADO', gravedad: 'INCIDENCIA', fecha: '2026-12-30', ventaId: 1, numero: 'VE-1' },
      { tipo: 'SIN_FACTURAR', gravedad: 'AVISO', fecha: '2026-12-29', ventaId: 2, numero: 'VE-2' },
      { tipo: 'SIN_CUENTA_POR_COBRAR', gravedad: 'INCIDENCIA', fecha: '2026-12-29', ventaId: 3, numero: 'VE-3' },
    ],
  } as unknown as ConciliacionVentas;

  function render() {
    const ventas = jasmine.createSpyObj<VentaGestionService>('VentaGestionService', ['conciliacion', 'conciliarVenta', 'conciliacionCaja']);
    ventas.conciliacion.and.returnValue(of(data));
    ventas.conciliacionCaja.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    const caja = jasmine.createSpyObj<VentaCajaService>('VentaCajaService', ['cobros']);
    caja.cobros.and.returnValue(of({ valor: 5, cobrado: 2, pendiente: 3, porReintegrar: 0, cobros: [] }));
    TestBed.configureTestingModule({
      providers: [{ provide: VentaGestionService, useValue: ventas }, { provide: VentaCajaService, useValue: caja }],
    });
    TestBed.overrideComponent(ConciliacionVentasPageComponent, { set: { template: '', imports: [] } });
    return { component: TestBed.createComponent(ConciliacionVentasPageComponent).componentInstance, ventas };
  }

  it('filters the differences by kind', () => {
    const { component } = render();
    component.filter('DTE_RECHAZADO');
    expect(component.rows().map(r => r.numero)).toEqual(['VE-1']);
  });

  it('offers to send a missing receivable with what is left to collect', () => {
    const { component } = render();
    expect(component.rows()[0].action).toBe(VENTAS_CONCILIACION_UI.RECONCILE);
    expect(component.rows()[2].action).toBe(VENTAS_CONCILIACION_UI.SEND_RECEIVABLE);
    expect(component.rows()[2].balance).toBe(3);
  });

  it('explains that Treasury is down and limits the range', () => {
    const { component, ventas } = render();
    component.select('cash');
    expect(component.cashError()).toBe(VENTAS_CONCILIACION_UI.CASH_UNAVAILABLE);
    component.from.set(new Date(2026, 0, 1));
    component.to.set(new Date(2026, 11, 30));
    component.loadCash();
    expect(component.tooLong()).toBeTrue();
    expect(ventas.conciliacionCaja).toHaveBeenCalledTimes(1);
  });
});
