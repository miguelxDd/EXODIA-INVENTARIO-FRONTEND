import { TestBed } from '@angular/core/testing';
import { MargenVenta, Venta } from '@core/models';
import { SessionService, VentaGestionService } from '@core/services';
import { of } from 'rxjs';
import { VentaMargenComponent } from './venta-margen.component';

describe('VentaMargenComponent', () => {
  const margin = { requiereAprobacion: true, aprobadoPor: null, lineas: [{ costo: null }] } as unknown as MargenVenta;

  function render(estado: Venta['estado'], allowed = true) {
    const ventas = jasmine.createSpyObj<VentaGestionService>('VentaGestionService', ['margen', 'aprobarMargen']);
    ventas.margen.and.returnValue(of(margin));
    TestBed.configureTestingModule({
      imports: [VentaMargenComponent],
      providers: [{ provide: VentaGestionService, useValue: ventas }, { provide: SessionService, useValue: { can: () => allowed } }],
    }).overrideComponent(VentaMargenComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(VentaMargenComponent);
    fixture.componentRef.setInput('sale', { id: 7, estado } as Venta);
    fixture.detectChanges();
    return { component: fixture.componentInstance, ventas };
  }

  it('offers the approval only while the sale is a draft', () => {
    const draft = render('BORRADOR').component;
    expect(draft.pending()).toBeTrue();
    expect(draft.missingCost()).toBeTrue();
    TestBed.resetTestingModule();
    expect(render('FACTURADA').component.pending()).toBeFalse();
  });

  it('does not ask for the margin without permission', () => {
    expect(render('BORRADOR', false).ventas.margen).not.toHaveBeenCalled();
  });
});
