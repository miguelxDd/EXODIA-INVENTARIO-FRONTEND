import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ScopeSegment } from '@core/models';
import { WarehouseCacheService } from '@core/services';
import { LocationLabelComponent } from './location-label.component';

describe('LocationLabelComponent', () => {
  const route: ScopeSegment[] = [
    { tipo: 'BODEGA', id: 1, codigo: 'BC', nombre: 'Bodega Central' },
    { tipo: 'ZONA', id: 2, codigo: 'ZSECO', nombre: 'Zona Seco' },
    { tipo: 'UBICACION', id: 9, codigo: 'ZSECO-99', nombre: 'ZSECO-99' },
  ];
  let inactive: ReturnType<typeof signal<ReadonlyMap<number, string | null>>>;

  beforeEach(() => {
    inactive = signal(new Map());
    TestBed.configureTestingModule({
      providers: [{
        provide: WarehouseCacheService,
        useValue: {
          inactiveCodes: inactive,
          locationsByBodega: signal(new Map([[1, []]])),
          failedBodegas: signal(new Set()),
          locationsOf: () => [],
          locationPathOf: () => null,
          loadBodegas: () => undefined,
          ensureLocations: () => undefined,
          resolveMissing: (id: number, _bodega: number, code: string) => inactive.set(new Map([[id, code]])),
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

  it('should fall back to the code when the API sends no route', () => {
    expect(render({ code: 'ZSECO-99' })).toContain('ZSECO-99 (inactiva)');
  });
});
