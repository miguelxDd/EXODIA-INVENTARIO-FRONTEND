import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { TributacionService } from '@core/services';
import { LiquidacionesPageComponent } from './liquidaciones-page.component';

describe('LiquidacionesPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: TributacionService, useValue: api }, { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } }] });
    TestBed.overrideComponent(LiquidacionesPageComponent, { set: { template: '' } });
    return TestBed.createComponent(LiquidacionesPageComponent).componentInstance;
  }

  it('opens the settlement it has just calculated', () => {
    const component = create({ liquidaciones: () => of([]), calcular: () => of({ id: 8 }) });
    const navigate = TestBed.inject(Router).navigate as jasmine.Spy;
    component.calculate();
    expect(navigate).toHaveBeenCalledWith(['/tributacion/liquidaciones', 8]);
  });
});
