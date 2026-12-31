import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CuentaPorPagarService, SessionService, TesoreriaService, EstructuraEmpresaService } from '@core/services';
import { PagoFormPageComponent } from './pago-form-page.component';

describe('PagoFormPageComponent', () => {
  const rows = [
    { id: 3, estado: 'PARCIAL', saldo: 20 },
    { id: 4, estado: 'BLOQUEADO', saldo: 5 },
  ];

  function create(pagar = jasmine.createSpy('pagar').and.returnValue(throwError(() => ({ status: 409 })))) {
    TestBed.configureTestingModule({
      imports: [PagoFormPageComponent],
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: { can: () => false, canAny: () => false } },
        { provide: TesoreriaService, useValue: {} },
        { provide: EstructuraEmpresaService, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ proveedorId: '9', documentoId: '3' }) } } },
        { provide: CuentaPorPagarService, useValue: {
          pagar,
          saldos: () => of({ proveedores: [{ proveedorId: 9, codigo: '0614', nombre: 'Uno' }] }),
          listar: () => of({ contenido: rows, total: 2 }),
        } },
      ],
    });
    TestBed.overrideComponent(PagoFormPageComponent, { set: { template: '' } });
    return { component: TestBed.createComponent(PagoFormPageComponent).componentInstance, pagar };
  }

  it('arrives with the chosen balance filled in and offers no amount for a blocked document', () => {
    const { component } = create();
    expect(component.sum()).toBe(20);
    expect(Object.keys(component.amounts.controls)).toEqual(['3']);
  });

  it('keeps the key while the payment does not change and shows why it failed', () => {
    const { component, pagar } = create();
    component.amounts.controls['3'].setValue(10);
    component.save();
    component.save();
    expect(pagar.calls.argsFor(0)[0].aplicaciones).toEqual([{ documentoId: 3, importe: 10 }]);
    expect(pagar.calls.argsFor(0)[1]).toBe(pagar.calls.argsFor(1)[1]);
    expect(component.error()).toBeTruthy();
  });

  it('does not send a payment without amounts', () => {
    const { component, pagar } = create();
    component.amounts.controls['3'].setValue(null);
    component.save();
    expect(pagar).not.toHaveBeenCalled();
  });
});
