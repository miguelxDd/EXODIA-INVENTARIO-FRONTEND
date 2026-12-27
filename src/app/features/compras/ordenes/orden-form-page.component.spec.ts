import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { EMPTY, of } from 'rxjs';
import { UnidadSeleccion } from '@core/models';
import { BodegaService, OrdenCompraService } from '@core/services';
import { OrdenFormPageComponent } from './orden-form-page.component';

describe('OrdenFormPageComponent', () => {
  const box: UnidadSeleccion = { presentacionId: 4, nombre: 'Caja ×24', factor: 24, decimales: 0, cantidadBase: 48, error: null };
  let orders: jasmine.SpyObj<OrdenCompraService>;

  function create() {
    orders = jasmine.createSpyObj<OrdenCompraService>('OrdenCompraService', ['crear']);
    orders.crear.and.returnValue(EMPTY);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: OrdenCompraService, useValue: orders },
        { provide: BodegaService, useValue: { listar: () => of([]) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(OrdenFormPageComponent, { set: { template: '', imports: [] } });
    const component = TestBed.createComponent(OrdenFormPageComponent).componentInstance;
    component.form.patchValue({ proveedorId: 1, bodegaDestinoId: 1 });
    component.lines.at(0).patchValue({ productoId: 9, cantidad: 2, precioUnitario: 24 });
    return component;
  }

  it('waits for the unit before saving and sends the chosen presentation', () => {
    const component = create();
    component.save();
    expect(orders.crear).not.toHaveBeenCalled();

    component.onUnit(component.lines.at(0), box);
    component.save();
    expect(orders.crear.calls.mostRecent().args[0].lineas)
      .toEqual([{ productoId: 9, presentacionId: 4, cantidad: 2, precioUnitario: 24 }]);
  });

  it('forgets the unit when the product of the line changes', () => {
    const component = create();
    component.onUnit(component.lines.at(0), box);
    component.lines.at(0).controls.productoId.setValue(10);
    component.save();
    expect(component.lines.at(0).controls.presentacionId.value).toBeNull();
    expect(orders.crear).not.toHaveBeenCalled();
  });
});
