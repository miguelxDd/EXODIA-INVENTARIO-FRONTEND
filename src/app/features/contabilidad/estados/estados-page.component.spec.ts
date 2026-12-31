import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ContabilidadService } from '@core/services';
import { EstadosPageComponent } from './estados-page.component';

describe('EstadosPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }] });
    TestBed.overrideComponent(EstadosPageComponent, { set: { template: '' } });
    return TestBed.createComponent(EstadosPageComponent).componentInstance;
  }

  it('asks for the balance of the main book and then the results', () => {
    const balanceGeneral = jasmine.createSpy('balanceGeneral').and.returnValue(of({}));
    const resultados = jasmine.createSpy('resultados').and.returnValue(of({}));
    const component = create({ libros: () => of([{ id: 5, principal: true }]), balanceGeneral, resultados });
    component.filters.controls.vista.setValue('resultados');
    expect(balanceGeneral.calls.mostRecent().args[0]).toBe(5);
    expect(resultados).toHaveBeenCalled();
  });
});
