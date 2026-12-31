import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ContabilidadService } from '@core/services';
import { PartidasPageComponent } from './partidas-page.component';

describe('PartidasPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }, { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ estado: 'APROBADA' }) } } }] });
    TestBed.overrideComponent(PartidasPageComponent, { set: { template: '' } });
    return TestBed.createComponent(PartidasPageComponent).componentInstance;
  }

  it('starts with the state of the address and pages on the server', () => {
    const partidas = jasmine.createSpy('partidas').and.returnValue(of({ contenido: [], total: 0 }));
    const component = create({ partidas, libros: () => of([]), cuentas: () => of([]) });
    component.page({ first: 40 });
    expect(partidas.calls.mostRecent().args).toEqual([jasmine.objectContaining({ estado: 'APROBADA' }), 2, 20]);
  });
});
