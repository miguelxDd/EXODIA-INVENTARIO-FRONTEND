import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { of } from 'rxjs';
import { PaginaResponse, UbicacionResponse } from '@core/models';
import { UbicacionService, WarehouseCacheService } from '@core/services';
import { DestinationLocationComponent } from './destination-location.component';

describe('DestinationLocationComponent', () => {
  const location = (id: number, extra: Partial<UbicacionResponse> = {}): UbicacionResponse =>
    ({ id, bodegaId: 1, codigo: `A-0${id}`, nombre: `A-0${id}`, ...extra });
  const page = (contenido: UbicacionResponse[], total = contenido.length) =>
    ({ contenido, totalElementos: total }) as PaginaResponse<UbicacionResponse>;
  let service: jasmine.SpyObj<UbicacionService>;

  function setUp(inputs: Record<string, unknown> = {}) {
    service = jasmine.createSpyObj('UbicacionService', ['buscar', 'obtenerPorId']);
    service.buscar.and.returnValue(of(page([location(1)], 80)));
    TestBed.configureTestingModule({
      providers: [
        { provide: UbicacionService, useValue: service },
        {
          provide: WarehouseCacheService,
          useValue: {
            loadBodegas: () => undefined, ensureTrees: () => undefined, ensureLocations: () => undefined,
            rememberLocations: () => undefined, locationOf: () => undefined, pathOfLocation: () => [],
          },
        },
      ],
    });
    TestBed.overrideComponent(DestinationLocationComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(DestinationLocationComponent);
    const control = new FormControl<number | null>(null);
    Object.entries({ control, bodegaId: 1, ...inputs }).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    return { component: fixture.componentInstance, control };
  }

  it('should search the warehouse by pages only when opened and as the person types', fakeAsync(() => {
    const { component } = setUp();
    expect(service.buscar).not.toHaveBeenCalled();

    component.open();
    tick();
    component.search('A-0');
    component.search('A-01');
    tick(300);

    expect(service.buscar.calls.allArgs().map(([filters]) => filters.texto)).toEqual([undefined, 'A-01']);
    expect(service.buscar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ bodegaId: 1, page: 0, size: 50 }));
    expect(component.options().map(o => o.id)).toEqual([1]);
  }));

  it('should join the searches of several zones without repeating a location', fakeAsync(() => {
    const { component } = setUp({ filters: [{ tipoZona: 'RECIBO' }, { tipoUbicacion: 'RECEPCION' }] });

    component.open();
    tick();

    expect(service.buscar).toHaveBeenCalledTimes(2);
    expect(component.options().length).toBe(1);
  }));

  it('should choose a scanned location only if the field would offer it', () => {
    const { component, control } = setUp({ excludedId: 2 });
    service.obtenerPorId.and.callFake(id => of(location(id, id === 4 ? { activo: false } : id === 5 ? { bodegaId: 9 } : {})));
    const chosen: boolean[] = [];

    [2, 4, 5, 3].forEach(id => component.choose(id).subscribe(ok => chosen.push(ok)));

    expect(chosen).toEqual([false, false, false, true]);
    expect(control.value).toBe(3);
  });
});
