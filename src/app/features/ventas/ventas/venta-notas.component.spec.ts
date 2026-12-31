import { TestBed } from '@angular/core/testing';
import { NotaAjusteVenta, Venta } from '@core/models';
import { ScopeOptionsService, SessionService, VentaCajaService } from '@core/services';
import { of } from 'rxjs';
import { VentaNotasComponent } from './venta-notas.component';

describe('VentaNotasComponent', () => {
  const credit = { id: 4, numero: 'NC-1', tipo: '05', estado: 'EMITIDA', total: 8 } as NotaAjusteVenta;
  let caja: jasmine.SpyObj<VentaCajaService>;

  function render(sale: Partial<Venta>, notes: NotaAjusteVenta[] = [], toRefund = 0) {
    caja = jasmine.createSpyObj<VentaCajaService>('VentaCajaService', ['notas', 'cobros', 'cargar', 'reintegrarNota', 'cuentasOrigen']);
    caja.notas.and.returnValue(of(notes));
    caja.cobros.and.returnValue(of({ valor: 0, cobrado: 0, pendiente: 0, porReintegrar: toRefund, cobros: [] }));
    caja.cargar.and.returnValue(of({ estado: 'EMITIDA' } as NotaAjusteVenta));
    caja.reintegrarNota.and.returnValue(of({ valor: 0, cobrado: 0, pendiente: 0, porReintegrar: 0, cobros: [] }));
    TestBed.configureTestingModule({
      imports: [VentaNotasComponent],
      providers: [
        { provide: VentaCajaService, useValue: caja },
        { provide: SessionService, useValue: { can: () => true } },
        { provide: ScopeOptionsService, useValue: { branches: () => of([]) } },
      ],
    }).overrideComponent(VentaNotasComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(VentaNotasComponent);
    fixture.componentRef.setInput('sale', { id: 7, numero: 'VE-000007', estado: 'FACTURADA', estadoDte: 'TRANSMITIDO', ...sale } as Venta);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('offers an additional charge only on an accepted tax credit', () => {
    expect(render({ tipoDocumento: '03' }).canCharge()).toBeTrue();
    TestBed.resetTestingModule();
    expect(render({ tipoDocumento: '01' }).canCharge()).toBeFalse();
  });

  it('sends the charge lines with one key', () => {
    const component = render({ tipoDocumento: '03' });
    component.openCharge();
    expect(component.chargeReady()).toBeFalse();
    component.set(0, { descripcion: 'Flete', precioUnitario: 5 });
    component.reason.set('Flete posterior');
    component.charge();
    expect(caja.cargar).toHaveBeenCalledWith(7, 'Flete posterior', [{ descripcion: 'Flete', cantidad: 1, precioUnitario: 5 }],
      jasmine.any(String));
  });

  it('refunds a credit note from the register only in cash', () => {
    const component = render({ tipoDocumento: '03', condicion: 'CONTADO', puntoVenta: { id: 2 } as Venta['puntoVenta'] }, [credit], 5);
    expect(component.rows()[0].refundable).toBeTrue();
    let moved = 0;
    component.moved.subscribe(() => moved++);
    component.openRefund(credit);
    component.reason.set('Devolvió la mercadería');
    component.refund();
    expect(caja.reintegrarNota).toHaveBeenCalledWith(7, 4, { formaPago: 'EFECTIVO', puntoVentaId: 2, motivo: 'Devolvió la mercadería' });
    expect(moved).toBe(1);
  });

  it('never offers a second refund of a note', () => {
    const done = { ...credit, reintegrado: true, reintegroImporte: 5 };
    expect(render({ condicion: 'CONTADO' }, [done], 5).rows()[0].refundable).toBeFalse();
  });

  it('never offers to refund a credit sale', () => {
    expect(render({ condicion: 'CREDITO' }, [credit], 5).rows()[0].refundable).toBeFalse();
  });
});
