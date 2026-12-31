import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ActivosService, ScopeOptionsService } from '@core/services';
import { ActivosPageComponent } from './activos-page.component';

describe('ActivosPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ActivosService, useValue: api }, { provide: ScopeOptionsService, useValue: { branches: () => of([]) } }, { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }] });
    TestBed.overrideComponent(ActivosPageComponent, { set: { template: '' } });
    return TestBed.createComponent(ActivosPageComponent).componentInstance;
  }

  it('filters on the server and registers with a key', () => {
    const listar = jasmine.createSpy('listar').and.returnValue(of({ contenido: [] }));
    const registrar = jasmine.createSpy('registrar').and.returnValue(of({ id: 1 }));
    const component = create({ listar, registrar, categorias: () => of([]) });
    component.filters.patchValue({ buscar: ' AF ' });
    component.load(0);
    component.save({ nombre: 'Servidor' });
    expect(listar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ buscar: 'AF', page: 0, size: 20 }));
    expect(registrar.calls.mostRecent().args[1]).toBeTruthy();
  });
});
