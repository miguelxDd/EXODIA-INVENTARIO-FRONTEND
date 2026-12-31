import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PlanificacionService } from '@core/services/planificacion.service';
import { SessionService } from '@core/services/session.service';
import { barras } from './cash-chart.component';
import { EscenarioPageComponent } from './escenario-page.component';

describe('cash chart', () => {
  it('should hang negative months below the zero line', () => {
    const [up, down] = barras([{ label: 'Ene', value: 75 }, { label: 'Feb', value: -25 }]);

    expect([up.offset, up.height]).toEqual([25, 75]);
    expect([down.offset, down.height, down.negative]).toEqual([0, 25, true]);
  });
});

describe('EscenarioPageComponent', () => {
  const version = {
    id: 2, escenarioId: 1, numero: 1, estado: 'BORRADOR', nota: null, huellaDatos: null, aprobadaEn: null,
    supuestos: [{ driver: 'DIAS_COBRO', desde: '2027-01', hasta: null, valor: 30 }],
  };
  let api: jasmine.SpyObj<PlanificacionService>;

  function create(estado: string) {
    api = jasmine.createSpyObj<PlanificacionService>('PlanificacionService', ['obtener', 'guardarSupuestos', 'proyeccion']);
    api.obtener.and.returnValue(of({ id: 1, versiones: [{ ...version, estado }] }) as unknown as ReturnType<PlanificacionService['obtener']>);
    api.guardarSupuestos.and.returnValue(of(version) as unknown as ReturnType<PlanificacionService['guardarSupuestos']>);
    api.proyeccion.and.returnValue(of({ version, meses: [], avisos: [] }) as unknown as ReturnType<PlanificacionService['proyeccion']>);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: PlanificacionService, useValue: api },
        { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => '' } },
      ],
    });
    return TestBed.createComponent(EscenarioPageComponent).componentInstance;
  }

  it('should save the months of each assumption as periods', () => {
    create('BORRADOR').save();

    expect(api.guardarSupuestos).toHaveBeenCalledWith(2, [{ driver: 'DIAS_COBRO', desde: '2027-01', hasta: null, valor: 30 }], null);
  });

  it('should not allow editing an approved version', () => {
    const page = create('APROBADA');

    expect(page.editable()).toBeFalse();
    expect(page.rows.disabled).toBeTrue();
  });
});
