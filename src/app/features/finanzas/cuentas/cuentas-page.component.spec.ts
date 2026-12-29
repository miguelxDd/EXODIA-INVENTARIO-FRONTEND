import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CuentaPorPagarService } from '@core/services';
import { CuentasPageComponent } from './cuentas-page.component';

describe('CuentasPageComponent', () => {
  function create(listar = jasmine.createSpy('listar').and.returnValue(of({ contenido: [], total: 0 }))) {
    TestBed.configureTestingModule({
      imports: [CuentasPageComponent],
      providers: [
        provideRouter([]),
        { provide: CuentaPorPagarService, useValue: { listar, saldos: () => of({ proveedores: [] }) } },
      ],
    });
    TestBed.overrideComponent(CuentasPageComponent, { set: { template: '' } });
    return { component: TestBed.createComponent(CuentasPageComponent).componentInstance, listar };
  }

  it('starts with the documents that still have a balance', () => {
    const { listar } = create();
    expect(listar).toHaveBeenCalledWith(jasmine.objectContaining({ conSaldo: true }), 0, 20);
  });

  it('filters by the chosen scope and by the supplier picked in the balances', () => {
    const { component, listar } = create();
    component.scope.setValue('bloqueadas');
    expect(listar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ estado: 'BLOQUEADO', conSaldo: undefined }));
    component.view.setValue('proveedores');
    component.onlySupplier({ proveedorId: 4, codigo: '0614', nombre: 'Uno' });
    expect(component.current()).toBe('documentos');
    expect(listar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ proveedorId: 4 }));
  });
});
