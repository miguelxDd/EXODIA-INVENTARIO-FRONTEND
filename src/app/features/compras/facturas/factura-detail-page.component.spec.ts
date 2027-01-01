import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FACTURA_UI } from '@core/constants';
import { Factura } from '@core/models';
import { FacturaProveedorService, SessionService } from '@core/services';
import { FacturaDetailPageComponent } from './factura-detail-page.component';

describe('FacturaDetailPageComponent', () => {
  const invoice = {
    id: 3, version: 2, estado: 'CON_DIFERENCIAS', creadoPor: 7, lineas: [], reglas: [], comparacion: [],
    ajusteCosto: { estado: null, error: null, lineas: [
      { lineaOrdenId: 1, productoId: 1, facturado: 25.2, esperado: 25, capitalizado: 0.1, variacion: 0.1, pendiente: 0 },
      { lineaOrdenId: 2, productoId: 2, facturado: 0.1, esperado: 0.2, capitalizado: 0, variacion: -0.1, pendiente: 0 },
    ] },
  } as unknown as Factura;

  function create(userId: number, api: object) {
    TestBed.configureTestingModule({
      imports: [FacturaDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', '3']]) } } },
        { provide: FacturaProveedorService, useValue: { obtener: () => of(invoice), ...api } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, userId: () => userId } },
      ],
    });
    TestBed.overrideComponent(FacturaDetailPageComponent, { set: { template: '' } });
    return TestBed.createComponent(FacturaDetailPageComponent).componentInstance;
  }

  it('sums the cost square to the cent', () => {
    const component = create(9, {});
    expect(component.total('facturado')).toBe(25.3);
    expect(component.total('variacion')).toBe(0);
    expect(component.own()).toBeFalse();
  });

  it('says why an invoice with payments cannot be voided', () => {
    const anular = jasmine.createSpy('anular').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { codigoError: 'COM-FAC-008', mensaje: 'La factura FP-000003 tiene pagos en Finanzas' },
    })));
    const component = create(9, { anular });
    component.voidInvoice('Duplicada');
    expect(component.error()).toContain('tiene pagos');
  });

  it('names the wrong issuer and explains the void of an expense invoice', () => {
    const component = create(9, {});
    component.invoice.set({ ...invoice, clase: 'GASTO' });
    expect(component.ruleName('PROVEEDOR')).toBe(FACTURA_UI.EXPENSE.WRONG_ISSUER);
    expect(component.voidHelp()).toBe(FACTURA_UI.EXPENSE.VOID_MESSAGE);
    expect(component.settlementState()).toBe(FACTURA_UI.SETTLEMENT.NOT_YET);
  });

  it('sends the version when the differences are accepted', () => {
    const aceptar = jasmine.createSpy('aceptar').and.returnValue(of({ ...invoice, estado: 'ACEPTADA' }));
    const component = create(7, { aceptar });
    expect(component.own()).toBeTrue();
    component.accept({ comentario: 'Precio nuevo' });
    expect(aceptar).toHaveBeenCalledWith(3, 2, 'Precio nuevo', undefined);
    expect(component.invoice()?.estado).toBe('ACEPTADA');
  });

  it('does not offer to accept a wrong receiver and asks to authorize extra quantity', () => {
    const component = create(9, {});
    const rules = (...names: string[]) => names.map(regla => ({ regla, resultado: 'DIFERENCIA' }));
    component.invoice.set({ ...invoice, reglas: rules('RECIBIDO') } as unknown as Factura);
    expect(component.acceptable()).toBeTrue();
    expect(component.overQuantity()).toBeTrue();
    component.invoice.set({ ...invoice, reglas: rules('PRECIO', 'RECEPTOR') } as unknown as Factura);
    expect(component.acceptable()).toBeFalse();
    expect(component.overQuantity()).toBeFalse();
  });
});
