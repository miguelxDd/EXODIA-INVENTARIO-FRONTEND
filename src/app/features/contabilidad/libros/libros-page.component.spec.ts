import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ContabilidadService } from '@core/services';
import { LibrosPageComponent } from './libros-page.component';

describe('LibrosPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }] });
    TestBed.overrideComponent(LibrosPageComponent, { set: { template: '' } });
    return TestBed.createComponent(LibrosPageComponent).componentInstance;
  }

  it('loads the years and periods of the main book', () => {
    const ejercicios = jasmine.createSpy('ejercicios').and.returnValue(of([{ id: 1, nombre: '2026' }]));
    const component = create({ libros: () => of([{ id: 2, principal: true }]), ejercicios,
      periodos: () => of([{ id: 9, ejercicioId: 1, estado: 'ABIERTO' }]) });
    expect(ejercicios).toHaveBeenCalledWith(2);
    expect(component.periods()[0].ejercicio).toBe('2026');
  });
});
