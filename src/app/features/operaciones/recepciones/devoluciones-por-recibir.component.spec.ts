import { TestBed } from '@angular/core/testing';
import { DevolucionPorRecibir } from '@core/models';
import { SessionService, VentaService } from '@core/services';
import { of } from 'rxjs';
import { DevolucionesPorRecibirComponent } from './devoluciones-por-recibir.component';

describe('DevolucionesPorRecibirComponent', () => {
  function render(allowed: boolean) {
    const ventas = jasmine.createSpyObj<VentaService>('VentaService', ['devolucionesPorRecibir']);
    ventas.devolucionesPorRecibir.and.returnValue(of([{ devolucionId: 1 } as DevolucionPorRecibir]));
    TestBed.configureTestingModule({
      imports: [DevolucionesPorRecibirComponent],
      providers: [{ provide: VentaService, useValue: ventas }, { provide: SessionService, useValue: { can: () => allowed } }],
    }).overrideComponent(DevolucionesPorRecibirComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(DevolucionesPorRecibirComponent);
    fixture.detectChanges();
    return { component: fixture.componentInstance, ventas };
  }

  it('lista lo aprobado', () => {
    expect(render(true).component.pending().length).toBe(1);
  });

  it('sin permiso no consulta', () => {
    expect(render(false).ventas.devolucionesPorRecibir).not.toHaveBeenCalled();
  });
});
