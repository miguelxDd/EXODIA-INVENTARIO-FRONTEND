import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { ActivosService, SessionService } from '@core/services';
import { CategoriasPageComponent } from './categorias-page.component';

describe('CategoriasPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ActivosService, useValue: api }, { provide: SessionService, useValue: { can: () => true } }] });
    TestBed.overrideComponent(CategoriasPageComponent, { set: { template: '', providers: [{ provide: MessageService, useValue: { add: () => undefined } }] } });
    return TestBed.createComponent(CategoriasPageComponent).componentInstance;
  }

  it('updates a category with its version', () => {
    const actualizarCategoria = jasmine.createSpy('actualizarCategoria').and.returnValue(of({}));
    const component = create({ categorias: () => of([]), politica: () => of({}), actualizarCategoria });
    component.open({ id: 2, version: 5, nombre: 'Cómputo' } as never);
    component.save({ nombre: 'Cómputo', activa: false });
    expect(actualizarCategoria).toHaveBeenCalledWith(2, { version: 5, nombre: 'Cómputo', activa: false });
  });
});
