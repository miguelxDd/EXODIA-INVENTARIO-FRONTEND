import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CalculoCorreccion, Venta } from '@core/models';
import { VentaService } from '@core/services';
import { VentaCorreccionDialogComponent } from './venta-correccion-dialog.component';

const sale = {
  id: 7, numero: 'VE-000007', estado: 'FACTURADA', tipoDocumento: '01', version: 4,
  lineas: [{ id: 3, productoId: 1, cantidad: 2, precioUnitario: 11.3, descuento: 0 }],
} as unknown as Venta;
const result = {
  totalAnterior: 22.6, totalNuevo: 10, ivaNuevo: 1.15, invalidaAnterior: true,
  lineas: [{ lineaId: 3, precioUnitario: 5, descuento: 0 }],
} as CalculoCorreccion;

describe('VentaCorreccionDialogComponent', () => {
  function create() {
    const ventas = jasmine.createSpyObj<VentaService>('VentaService', ['calcularCorreccion', 'corregir']);
    ventas.calcularCorreccion.and.returnValue(of(result));
    ventas.corregir.and.returnValue(of(sale));
    TestBed.configureTestingModule({ providers: [{ provide: VentaService, useValue: ventas }] });
    TestBed.overrideComponent(VentaCorreccionDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(VentaCorreccionDialogComponent);
    fixture.componentRef.setInput('sale', sale);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    return { component: fixture.componentInstance, ventas };
  }

  const persona = { nombre: 'Ana', tipoDocumento: '13', numDocumento: '01234567-8' };

  it('sends the total the user saw and who asks for the invalidation', () => {
    const { component, ventas } = create();
    component.price(0, 5);
    component.calculate();
    component.reason.set('Precio mal capturado');
    expect(component.ready()).toBeFalse();
    component.authorizer.set(persona);
    component.requester.set(persona);
    component.submit();
    expect(ventas.corregir).toHaveBeenCalledWith(7, jasmine.objectContaining({
      version: 4, totalConfirmado: 10, lineas: [{ lineaId: 3, precioUnitario: 5 }], responsable: persona,
    }));
  });

  it('asks for a new total after any change', () => {
    const { component } = create();
    component.calculate();
    expect(component.result()).not.toBeNull();
    component.discount(0, 1);
    expect(component.result()).toBeNull();
  });

  it('takes the converted prices when the document type changes', () => {
    const { component, ventas } = create();
    component.changeType('03');
    expect(ventas.calcularCorreccion).toHaveBeenCalledWith(7, '03', undefined);
    expect(component.rows()[0].precio).toBe(5);
  });
});
