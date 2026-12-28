import { TestBed } from '@angular/core/testing';
import { ScopeSegment, UbicacionResponse } from '@core/models';
import { WarehouseCacheService } from '@core/services';
import { LocationLabelComponent } from './location-label.component';

describe('LocationLabelComponent', () => {
  const route: ScopeSegment[] = [
    { tipo: 'BODEGA', id: 1, codigo: 'BC', nombre: 'Bodega Central' },
    { tipo: 'ZONA', id: 2, codigo: 'ZSECO', nombre: 'Zona Seco' },
    { tipo: 'UBICACION', id: 9, codigo: 'ZSECO-99', nombre: 'ZSECO-99' },
  ];
  let location: UbicacionResponse | undefined;

  beforeEach(() => {
    location = { id: 9, bodegaId: 1, codigo: 'ZSECO-99', nombre: 'ZSECO-99', activo: false };
    TestBed.configureTestingModule({
      providers: [{
        provide: WarehouseCacheService,
        useValue: {
          locationOf: () => location,
          locationState: () => ({ status: 'unavailable' }),
          pathOfLocation: () => route.map(s => ({ type: s.tipo, id: s.id, code: s.codigo, name: s.nombre })),
          loadBodegas: () => undefined,
          ensureLocations: () => undefined,
        },
      }],
    });
  });

  function render(inputs: Record<string, unknown>): string {
    const fixture = TestBed.createComponent(LocationLabelComponent);
    Object.entries({ bodegaId: 1, ubicacionId: 9, ...inputs }).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    fixture.detectChanges();
    return fixture.nativeElement.textContent;
  }

  it('should name an inactive location with the route sent by the API', () => {
    const text = render({ route, compact: true });

    expect(text).toContain('Zona Seco');
    expect(text).toContain('ZSECO-99');
    expect(text).toContain('(inactiva)');
  });

  it('should mark an inactive location it reads by id', () => {
    expect(render({})).toContain('(inactiva)');
  });

  it('should not mark an active location', () => {
    location = { ...location!, activo: true };

    expect(render({ route })).not.toContain('(inactiva)');
  });

  it('should fall back to the code when the location cannot be read', () => {
    location = undefined;

    expect(render({ code: 'ZSECO-99' })).toContain('ZSECO-99');
  });
});
