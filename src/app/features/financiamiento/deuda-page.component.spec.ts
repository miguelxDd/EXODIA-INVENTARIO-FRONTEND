import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FinanciamientoService } from '@core/services';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { DeudaPageComponent } from './deuda-page.component';

describe('DeudaPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: FinanciamientoService, useValue: api }] });
    TestBed.overrideComponent(DeudaPageComponent, { set: { template: '', providers: [UsdPipe] } });
    return TestBed.createComponent(DeudaPageComponent).componentInstance;
  }

  it('accrues the period and reads the portions again', () => {
    const porciones = jasmine.createSpy('porciones').and.returnValue(of({ contratos: [] }));
    const component = create({ porciones, devengar: () => of({ devengados: 1, importe: 10, yaDevengados: 0, omitidos: [] }) });
    component.accrue();
    expect(porciones).toHaveBeenCalledTimes(2);
    expect(component.summary()).toContain('$10.00');
  });
});
