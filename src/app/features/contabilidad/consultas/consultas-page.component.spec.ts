import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ContabilidadService } from '@core/services';
import { ConsultasPageComponent } from './consultas-page.component';

describe('ConsultasPageComponent', () => {
  function create() {
    const api = {
      libros: () => of([{ id: 3, codigo: 'P', nombre: 'Principal', principal: true }]),
      cuentas: () => of([]),
      balanza: jasmine.createSpy('balanza').and.returnValue(of({ cuentas: [] })),
      mayor: jasmine.createSpy('mayor').and.returnValue(of({ movimientos: { contenido: [] } })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ContabilidadService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(ConsultasPageComponent, { set: { template: '' } });
    return { api, component: TestBed.createComponent(ConsultasPageComponent).componentInstance };
  }

  it('starts with the trial balance of the main book', () => {
    const { api } = create();
    expect(api.balanza.calls.mostRecent().args[0]).toBe(3);
  });

  it('asks for an account before querying the ledger', () => {
    const { api, component } = create();
    component.filters.controls.vista.setValue('mayor');
    expect(api.mayor).not.toHaveBeenCalled();
    expect(component.hint()).not.toBeNull();
    component.openLedger(8);
    component.search();
    expect(api.mayor.calls.mostRecent().args[1]).toBe(8);
  });
});
