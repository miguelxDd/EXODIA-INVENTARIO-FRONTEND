import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { EMPTY, of, throwError } from 'rxjs';
import { EquivalenciaCacheService, OrdenCompraService, ProductoCacheService, SessionService } from '@core/services';
import { OrdenDetailPageComponent } from './orden-detail-page.component';

describe('OrdenDetailPageComponent', () => {
  it('names the quantities of an order older than the units with the base unit of the product', () => {
    const order = {
      id: 1, estado: 'APROBADA',
      lineas: [{ id: 1, productoId: 9, cantidad: 15, cantidadRecibida: 0, saldo: 15, unidadNombre: null }],
    };
    const ensure = jasmine.createSpy('ensure');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => of(order), evaluacion: () => EMPTY } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, companyName: () => 'Empresa' } },
      ],
    });
    TestBed.overrideComponent(OrdenDetailPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: {} },
          { provide: MessageService, useValue: {} },
          { provide: EquivalenciaCacheService, useValue: { ensure, baseName: () => 'Unidad' } },
        ],
      },
    });
    const component = TestBed.createComponent(OrdenDetailPageComponent).componentInstance;

    expect(ensure).toHaveBeenCalledWith([9, 9]);
    expect(component.lines()[0].ordered).toBe('15 Unidades');
    expect(component.pending()).toBe('15 Unidades');
  });

  it('does not let who created or edited the draft approve it', () => {
    const order = signal({ id: 1, estado: 'BORRADOR', creadoPor: 7, modificadoPor: 8, lineas: [] });
    const userId = signal(7);
    const exempt = signal(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => of(order()), evaluacion: () => EMPTY } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { can: () => true, canAny: () => true, userId, sinSegundaFirma: exempt, companyName: () => 'Empresa' } },
      ],
    });
    TestBed.overrideComponent(OrdenDetailPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: {} },
          { provide: MessageService, useValue: {} },
          { provide: EquivalenciaCacheService, useValue: { ensure: () => undefined, baseName: () => null } },
        ],
      },
    });
    const component = TestBed.createComponent(OrdenDetailPageComponent).componentInstance;

    for (const [user, blocked] of [[7, true], [8, true], [9, false]] as const) {
      userId.set(user);
      expect(component.ownApprovalBlock() !== null).withContext(`${user}`).toBe(blocked);
    }
    userId.set(7);
    exempt.set(true);
    expect(component.ownApprovalBlock()).toBeNull();
  });

  it('offers to send, not to approve, a draft that needs several signatures and says why one cannot sign', () => {
    const order = signal<Record<string, unknown>>({ id: 1, estado: 'BORRADOR', requiereEnvio: true, lineas: [] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => of(order()), evaluacion: () => EMPTY } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, userId: () => 9, companyName: () => 'Empresa' } },
      ],
    });
    TestBed.overrideComponent(OrdenDetailPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: {} },
          { provide: MessageService, useValue: {} },
          { provide: EquivalenciaCacheService, useValue: { ensure: () => undefined, baseName: () => null } },
        ],
      },
    });
    const component = TestBed.createComponent(OrdenDetailPageComponent).componentInstance;

    expect(component.canSend()).toBeTrue();
    expect(component.canApprove()).toBeFalse();

    component.order.set({ ...component.order()!, estado: 'PENDIENTE_APROBACION', requiereEnvio: false,
      impedimentoFirma: 'Ya firmaste esta orden' });
    expect(component.canSend()).toBeFalse();
    expect(component.canApprove()).toBeTrue();
    expect(component.canReject()).toBeTrue();
    expect(component.ownApprovalBlock()).toBe('Ya firmaste esta orden');
  });

  it('goes back to the list when the order is out of the reach of the user', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => throwError(() => ({ status: 404, error: { codigo: 'ACC-105' } })) } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, companyName: () => 'Empresa' } },
      ],
    });
    TestBed.overrideComponent(OrdenDetailPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: {} },
          { provide: MessageService, useValue: {} },
          { provide: EquivalenciaCacheService, useValue: {} },
        ],
      },
    });
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    TestBed.createComponent(OrdenDetailPageComponent);

    expect(navigate).toHaveBeenCalledOnceWith(['/compras/ordenes'], { replaceUrl: true });
  });

  it('approves with the version the person was reading, even if the order changes meanwhile', () => {
    const order = { id: 1, numero: 'OC-000001', estado: 'BORRADOR', version: 3, lineas: [] };
    const aprobar = jasmine.createSpy('aprobar').and.returnValue(of({ ...order, estado: 'APROBADA', version: 4 }));
    let accept = () => undefined as void;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => of(order), aprobar } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, userId: () => 9, companyName: () => 'Empresa' } },
      ],
    });
    TestBed.overrideComponent(OrdenDetailPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: { confirm: (c: { accept: () => void }) => accept = c.accept } },
          { provide: MessageService, useValue: { add: () => undefined } },
          { provide: EquivalenciaCacheService, useValue: { ensure: () => undefined, baseName: () => null } },
        ],
      },
    });
    const component = TestBed.createComponent(OrdenDetailPageComponent).componentInstance;

    component.confirmApprove();
    component.order.set({ ...component.order()!, version: 5 });
    accept();

    expect(aprobar).toHaveBeenCalledOnceWith(1, 3);
  });

  it('closes only an approved or partly received order, and not with receipts to confirm', () => {
    const order = { id: 1, estado: 'PARCIAL', version: 2, lineas: [] };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => of(order), evaluacion: () => EMPTY } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, companyName: () => 'Empresa' } },
      ],
    });
    TestBed.overrideComponent(OrdenDetailPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: {} },
          { provide: MessageService, useValue: { add: () => undefined } },
          { provide: EquivalenciaCacheService, useValue: { ensure: () => undefined, baseName: () => null } },
        ],
      },
    });
    const component = TestBed.createComponent(OrdenDetailPageComponent).componentInstance;

    expect(component.canClose()).toBeTrue();
    expect(component.closeBlock()).toBeNull();
    component.pendingReceipts.set(1);
    expect(component.closeBlock()).not.toBeNull();
    component.onClosed({ ...order, estado: 'CERRADA' } as never);
    expect(component.canClose()).toBeFalse();
  });

  it('receives only goods in a warehouse and blocks the approval the policy refuses', () => {
    const order = {
      id: 1, estado: 'PENDIENTE_APROBACION',
      lineas: [{ id: 1, tipoLinea: 'SERVICIO', productoId: null, descripcion: 'Flete', cantidad: 1, cantidadRecibida: 0, saldo: 1 }],
    };
    const evaluation = {
      cumple: false, hallazgos: [{ codigo: 'COM-POL-012', severidad: 'BLOQUEO', campo: 'proveedorId', mensaje: 'Suspendido' }],
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => of(order), evaluacion: () => of(evaluation) } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, userId: () => 9, companyName: () => 'Empresa' } },
      ],
    });
    TestBed.overrideComponent(OrdenDetailPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: {} },
          { provide: MessageService, useValue: {} },
          { provide: EquivalenciaCacheService, useValue: { ensure: () => undefined, baseName: () => null } },
        ],
      },
    });
    const component = TestBed.createComponent(OrdenDetailPageComponent).componentInstance;

    expect(component.receivable()).toBeFalse();
    expect(component.hasServices()).toBeTrue();
    expect(component.policyBlocked()).toBeTrue();
    expect(component.findingsFor('proveedorId').length).toBe(1);
    expect(component.approvalBlock()).not.toBeNull();
  });

});
