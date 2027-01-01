import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { ContabilidadService, SessionService } from '@core/services';
import { ReglasPageComponent } from './reglas-page.component';

describe('ReglasPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }, { provide: SessionService, useValue: { sinSegundaFirma: () => false, userId: () => 1 } }] });
    TestBed.overrideComponent(ReglasPageComponent, { set: { template: '', templateUrl: undefined, providers: [{ provide: MessageService, useValue: { add: () => undefined } }] } });
    return TestBed.createComponent(ReglasPageComponent).componentInstance;
  }

  it('tells who wrote a version and does not save an empty rule', () => {
    const crearRegla = jasmine.createSpy('crearRegla');
    const component = create({ cuentas: () => of([]), reglas: () => of([]), crearRegla });
    component.openForm('new');
    component.save();
    expect(component.mine({ creadoPor: 1 } as never)).toBeTrue();
    expect(crearRegla).not.toHaveBeenCalled();
  });
});
