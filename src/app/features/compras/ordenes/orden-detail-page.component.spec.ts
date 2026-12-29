import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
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
        { provide: OrdenCompraService, useValue: { obtener: () => of(order) } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => 'Empresa' } },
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
    expect(component.lines()[0].ordered).toBe('15 Unidad');
    expect(component.pending()).toBe('15 Unidad');
  });

  it('goes back to the list when the order is out of the reach of the user', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: OrdenCompraService, useValue: { obtener: () => throwError(() => ({ status: 404, error: { codigo: 'ACC-105' } })) } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => 'Empresa' } },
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
});
