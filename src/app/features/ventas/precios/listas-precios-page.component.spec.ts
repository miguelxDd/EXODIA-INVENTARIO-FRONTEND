import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ListaPreciosService, ScopeOptionsService } from '@core/services';
import { ListasPreciosPageComponent } from './listas-precios-page.component';

describe('ListasPreciosPageComponent', () => {
  let service: jasmine.SpyObj<ListaPreciosService>;

  function create(): ListasPreciosPageComponent {
    service = jasmine.createSpyObj<ListaPreciosService>('ListaPreciosService', ['listas', 'canales', 'crearLista']);
    service.listas.and.returnValue(of([]));
    service.canales.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ListaPreciosService, useValue: service },
        { provide: ScopeOptionsService, useValue: { branches: () => of([]) } },
      ],
    });
    TestBed.overrideComponent(ListasPreciosPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ListasPreciosPageComponent).componentInstance;
  }

  it('does not send a scope without customer, channel or branch', () => {
    const component = create();
    component.openList();
    component.listForm.patchValue({ codigo: 'A', nombre: 'A' });
    component.addScope();
    component.saveList();
    expect(service.crearLista).not.toHaveBeenCalled();
    expect(component.saveError()).toBe(component.ui.EMPTY_SCOPE);
  });

  it('sends the dates and scopes of a new list', () => {
    const component = create();
    (service.crearLista as jasmine.Spy).and.returnValue(of({ id: 1 }));
    component.openList();
    component.listForm.patchValue({ codigo: 'A', nombre: ' Temporada ', vigenteDesde: new Date(2026, 2, 1) });
    component.addScope({ clienteId: 5, canal: null, sucursalId: null });
    component.saveList();
    const body = service.crearLista.calls.mostRecent().args[0];
    expect(body.vigenteDesde).toBe('2026-03-01');
    expect(body.nombre).toBe('Temporada');
    expect(body.alcances).toEqual([{ clienteId: 5, canal: null, sucursalId: null }]);
  });
});
