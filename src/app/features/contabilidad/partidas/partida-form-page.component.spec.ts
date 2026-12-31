import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ContabilidadService, ScopeOptionsService, TerceroService } from '@core/services';
import { PartidaFormPageComponent } from './partida-form-page.component';

describe('PartidaFormPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }, { provide: ScopeOptionsService, useValue: { branches: () => of([]) } }, { provide: TerceroService, useValue: {} }, { provide: Router, useValue: {} }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } }] });
    TestBed.overrideComponent(PartidaFormPageComponent, { set: { template: '' } });
    return TestBed.createComponent(PartidaFormPageComponent).componentInstance;
  }

  it('proposes the difference on the missing side and does not save incomplete entries', () => {
    const crearPartida = jasmine.createSpy('crearPartida');
    const component = create({ libros: () => of([]), cuentas: () => of([]), dimensiones: () => of([]), crearPartida });
    component.lines.at(0).controls.importe.setValue(10);
    component.addLine();
    expect(component.lines.at(2).getRawValue()).toEqual(jasmine.objectContaining({ sentido: 'HABER', importe: 10 }));
    component.save();
    expect(crearPartida).not.toHaveBeenCalled();
  });
});
