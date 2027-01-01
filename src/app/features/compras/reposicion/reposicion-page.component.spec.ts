import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { REPOSICION_UI } from '@core/constants';
import { SugerenciaReposicion } from '@core/models';
import { ReposicionService, ScopeOptionsService, SessionService } from '@core/services';
import { ReposicionPageComponent } from './reposicion-page.component';

const row = (over: Partial<SugerenciaReposicion>) => ({
  productoId: 1, producto: 'Clavos', proveedorId: 5, precio: 2, cantidad: 4, cantidadBase: 48, ...over,
} as SugerenciaReposicion);

describe('ReposicionPageComponent', () => {
  function create(): ReposicionPageComponent {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ReposicionService, useValue: {} },
        { provide: ScopeOptionsService, useValue: { warehouses: () => of([]) } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    return TestBed.runInInjectionContext(() => new ReposicionPageComponent());
  }

  it('sends a changed quantity in base units and leaves the suggested one to the server', () => {
    const page = create();
    const changed = row({});
    const kept = row({ productoId: 2 });
    page.form.controls.bodegaId.setValue(null, { emitEvent: false });
    page.select([changed, kept]);
    page.setQuantity(changed, 5);
    expect(page.request().lineas).toEqual([{ productoId: 1, cantidadBase: 60 }, { productoId: 2 }]);
  });

  it('blocks an order for several suppliers or without a list price', () => {
    const page = create();
    page.select([row({}), row({ productoId: 2, proveedorId: 6 })]);
    expect(page.orderBlock()).toBe(REPOSICION_UI.ORDER_ONE_SUPPLIER);
    page.select([row({ precio: null })]);
    expect(page.orderBlock()).toBe(REPOSICION_UI.ORDER_NEEDS_PRICE);
    page.select([row({})]);
    expect(page.orderBlock()).toBeNull();
  });
});
