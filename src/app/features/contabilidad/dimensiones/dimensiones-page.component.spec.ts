import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ContabilidadService } from '@core/services';
import { DimensionesPageComponent } from './dimensiones-page.component';

describe('DimensionesPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }] });
    TestBed.overrideComponent(DimensionesPageComponent, { set: { template: '' } });
    return TestBed.createComponent(DimensionesPageComponent).componentInstance;
  }

  it('updates a dimension with its version and keeps the code', () => {
    const actualizarDimension = jasmine.createSpy('actualizarDimension').and.returnValue(of({}));
    const component = create({ dimensiones: () => of([]), actualizarDimension });
    component.open({ id: 3, codigo: 'ADM', nombre: 'Administración', activo: true, version: 4 } as never);
    component.save();
    expect(actualizarDimension).toHaveBeenCalledWith(3, { version: 4, nombre: 'Administración', activo: true });
  });
});
