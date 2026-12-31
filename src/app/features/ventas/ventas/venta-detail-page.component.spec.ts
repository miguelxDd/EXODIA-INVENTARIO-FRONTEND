import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { VENTAS_UI } from '@core/constants';
import { Venta } from '@core/models';
import { SessionService, VentaService } from '@core/services';
import { VentaDetailPageComponent } from './venta-detail-page.component';

const sale = (patch: Partial<Venta>): Venta =>
  ({ id: 7, numero: 'VE-000007', estado: 'CONFIRMADA', lineas: [], ...patch }) as Venta;

describe('VentaDetailPageComponent reservation', () => {
  function create(value: Venta, failure?: number, granted: readonly string[] = []) {
    const ventas = jasmine.createSpyObj<VentaService>('VentaService', ['obtener', 'ejecutar']);
    ventas.obtener.and.returnValue(of(value));
    ventas.ejecutar.and.returnValue(failure ? throwError(() => new HttpErrorResponse({ status: failure })) : of(value));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: VentaService, useValue: ventas },
        { provide: SessionService, useValue: { can: (action: string) => granted.includes(action), companyId: () => 1 } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
      ],
    });
    TestBed.overrideComponent(VentaDetailPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(VentaDetailPageComponent).componentInstance;
  }

  const ui = VENTAS_UI.DETAIL;

  it('offers to fix a failed dispatch only with both reopening and editing', () => {
    expect(create(sale({}), undefined, ['ventas.venta.reabrir']).canFix()).toBeFalse();
    TestBed.resetTestingModule();
    expect(create(sale({}), undefined, ['ventas.venta.reabrir', 'ventas.venta.editar']).canFix()).toBeTrue();
  });

  it('offers to reserve again once the reservation expired', () => {
    const component = create(sale({ reservaEstado: 'APARTADA', reservaVenceEn: '2020-01-01T10:00:00Z' }));
    expect(component.reservation()!.retry).toBe(ui.RESERVE_AGAIN);
  });

  it('only informs while the reservation is alive', () => {
    const component = create(sale({ reservaEstado: 'APARTADA', reservaVenceEn: '2999-01-01T10:00:00Z' }));
    expect(component.reservation()).toEqual(jasmine.objectContaining({ severity: 'info', retry: null }));
  });

  it('offers to retry a draft left in doubt and explains a 503', () => {
    const component = create(sale({ estado: 'BORRADOR', reservaEstado: 'EN_DUDA' }), 503);
    expect(component.reservation()!.retry).toBe(ui.RETRY_CONFIRM);
    component.retryConfirm();
    expect(component.actionError()).toBe(ui.CONFIRM_UNAVAILABLE);
  });
});

describe('VentaDetailPageComponent entrega de pedido', () => {
  it('keeps the sale of an order loaded as a draft with its order', () => {
    const ventas = jasmine.createSpyObj<VentaService>('VentaService', ['obtener', 'ejecutar']);
    ventas.obtener.and.returnValue(of(sale({ estado: 'BORRADOR', pedidoId: 3, pedidoNumero: 'PV-000003' })));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: VentaService, useValue: ventas },
        { provide: SessionService, useValue: { can: () => false, companyId: () => 1 } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
      ],
    });
    TestBed.overrideComponent(VentaDetailPageComponent, { set: { template: '', imports: [] } });
    const component = TestBed.createComponent(VentaDetailPageComponent).componentInstance;
    expect(component.sale()!.pedidoId).toBe(3);
    expect(component.fromOrderText).toBeTruthy();
  });
});
