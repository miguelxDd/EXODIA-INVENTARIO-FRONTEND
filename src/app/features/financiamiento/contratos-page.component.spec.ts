import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { FinanciamientoService, ScopeOptionsService, SessionService } from '@core/services';
import { ContratosPageComponent } from './contratos-page.component';

describe('ContratosPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: FinanciamientoService, useValue: api }, { provide: SessionService, useValue: { can: () => true } }, { provide: ScopeOptionsService, useValue: { branches: () => of([]) } }, { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }] });
    TestBed.overrideComponent(ContratosPageComponent, { set: { template: '' } });
    return TestBed.createComponent(ContratosPageComponent).componentInstance;
  }

  it('sends the rate as a number with a key', () => {
    const registrar = jasmine.createSpy('registrar').and.returnValue(of({ id: 1 }));
    const component = create({ listar: () => of({ contenido: [] }), registrar });
    component.save({ tasaAnual: '12.5' });
    expect(registrar.calls.mostRecent().args[0].tasaAnual).toBe(12.5);
    expect(registrar.calls.mostRecent().args[1]).toBeTruthy();
  });
});
