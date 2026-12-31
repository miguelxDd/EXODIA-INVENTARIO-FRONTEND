import { TestBed } from '@angular/core/testing';
import { SessionService, VentaGestionService } from '@core/services';
import { of } from 'rxjs';
import { ComisionesPageComponent } from './comisiones-page.component';

describe('ComisionesPageComponent', () => {
  function render(granted: string[]) {
    const ventas = jasmine.createSpyObj<VentaGestionService>('VentaGestionService',
      ['reglas', 'liquidaciones', 'misLiquidaciones', 'calcularLiquidacion']);
    ventas.reglas.and.returnValue(of([]));
    ventas.misLiquidaciones.and.returnValue(of([]));
    ventas.liquidaciones.and.returnValue(of([]));
    ventas.calcularLiquidacion.and.returnValue(of({}) as never);
    TestBed.configureTestingModule({
      providers: [{ provide: VentaGestionService, useValue: ventas },
        { provide: SessionService, useValue: { can: (a: string) => granted.includes(a) } }],
    });
    TestBed.overrideComponent(ComisionesPageComponent, { set: { template: '', imports: [] } });
    return { component: TestBed.createComponent(ComisionesPageComponent).componentInstance, ventas };
  }

  it('shows a seller only their own commissions', () => {
    const { component, ventas } = render(['ventas.comision.consultar_propia']);
    expect(component.tab()).toBe('mine');
    expect(ventas.misLiquidaciones).toHaveBeenCalled();
    expect(ventas.reglas).not.toHaveBeenCalled();
  });

  it('calculates the chosen month', () => {
    const { component, ventas } = render(['ventas.comision.consultar']);
    component.period.set(new Date(2026, 11, 15));
    component.calculate();
    expect(ventas.calcularLiquidacion).toHaveBeenCalledWith('2026-12');
  });
});
