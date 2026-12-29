import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { DevolucionPorDespachar } from '@core/models';
import { DevolucionProveedorService } from '@core/services';
import { DespachoDevolucionesPageComponent } from './despacho-devoluciones-page.component';

const item: DevolucionPorDespachar = {
  id: 1, numero: 'DP-000001', ordenNumero: 'OC-000001', proveedorId: 9, bodegaId: 1, motivo: 'Dañado',
  lineas: [{ productoId: 5, cantidad: 4 }], contenedores: [],
};

describe('DespachoDevolucionesPageComponent', () => {
  const api = jasmine.createSpyObj<DevolucionProveedorService>('api', ['porDespachar', 'paraDespachar', 'despachar']);

  function create(): DespachoDevolucionesPageComponent {
    api.porDespachar.and.returnValue(of([]));
    api.despachar.calls.reset();
    TestBed.configureTestingModule({ providers: [{ provide: DevolucionProveedorService, useValue: api }] })
      .overrideComponent(DespachoDevolucionesPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(DespachoDevolucionesPageComponent).componentInstance;
  }

  it('does not dispatch without containers', () => {
    const page = create();
    page.current.set(item);

    page.confirm();

    expect(api.despachar).not.toHaveBeenCalled();
    expect(page.dialogError()).toBeTruthy();
  });

  it('keeps the idempotency key while the outcome is unknown', () => {
    const page = create();
    page.current.set(item);
    page.set(7, 4);
    api.despachar.and.returnValue(throwError(() => ({ status: 503 })));

    page.confirm();
    page.confirm();

    const [first, second] = api.despachar.calls.allArgs();
    expect(first[1]).toEqual([{ contenedorId: 7, cantidad: 4 }]);
    expect(second[2]).toBe(first[2]);
  });
});
