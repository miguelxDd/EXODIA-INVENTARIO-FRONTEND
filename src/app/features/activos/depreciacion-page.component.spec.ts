import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ActivosService } from '@core/services';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { DepreciacionPageComponent } from './depreciacion-page.component';

describe('DepreciacionPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ActivosService, useValue: api }] });
    TestBed.overrideComponent(DepreciacionPageComponent, { set: { template: '', providers: [UsdPipe] } });
    return TestBed.createComponent(DepreciacionPageComponent).componentInstance;
  }

  it('adds the period in cents and reports the run', () => {
    const component = create({
      depreciacionesDelPeriodo: () => of([{ importe: 0.1 }, { importe: 0.2 }]),
      depreciar: () => of({ periodo: '2026-12', depreciados: 2, importe: 0.3, yaDepreciados: 0, omitidos: [] }),
    });
    component.run();
    expect(component.total()).toBe(0.3);
    expect(component.summary()).toContain('$0.30');
  });
});
