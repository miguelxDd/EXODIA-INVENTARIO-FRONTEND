import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BodegaResponse, NodoResponse, UbicacionResponse } from '@core/models';
import { pathText } from '@core/utils/location-path';
import { ScopeOptionsService } from './scope-options.service';
import { SessionService } from './session.service';
import { StructureService } from './structure.service';
import { UbicacionService } from './ubicacion.service';
import { WarehouseCacheService } from './warehouse-cache.service';

describe('WarehouseCacheService', () => {
  const bodegas: BodegaResponse[] = [{ id: 1, codigo: 'B1', nombre: 'Central' }];
  const ubicaciones: UbicacionResponse[] = [{ id: 7, bodegaId: 1, codigo: 'A-01', nombre: 'Pasillo A' }];
  let options: jasmine.SpyObj<ScopeOptionsService>;
  let branch: number | null;
  let ubicacionService: jasmine.SpyObj<UbicacionService>;
  let structureService: jasmine.SpyObj<StructureService>;

  beforeEach(() => {
    options = jasmine.createSpyObj('ScopeOptionsService', ['warehouses', 'transferDestinations']);
    branch = null;
    ubicacionService = jasmine.createSpyObj('UbicacionService', ['obtenerPorId']);
    structureService = jasmine.createSpyObj('StructureService', ['tree']);
    structureService.tree.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: ScopeOptionsService, useValue: options },
        { provide: UbicacionService, useValue: ubicacionService },
        { provide: StructureService, useValue: structureService },
        { provide: SessionService, useValue: { contextKey: () => '1:', scope: () => null, branchId: () => branch, can: () => true } },
      ],
    });
  });

  it('names the path of a location and offers bodegas as code and name', () => {
    options.warehouses.and.returnValue(of(bodegas));
    ubicacionService.obtenerPorId.and.returnValue(of({ ...ubicaciones[0], nodoId: 5 }));
    structureService.tree.and.returnValue(of([{
      nodo: { id: 5, bodegaId: 1, tipo: 'ZONA', segmento: 'Z01', codigo: 'Z01', nombre: 'Zona A' } as NodoResponse, ubicaciones: 1, hijos: [],
    }]));
    const cache = TestBed.inject(WarehouseCacheService);
    cache.loadBodegas();
    cache.ensureLocations([{ bodegaId: 1, ubicacionId: 7 }]);

    expect(cache.bodegaOptions()).toEqual([{ id: 1, label: 'B1 · Central' }]);
    expect(pathText(cache.locationPathOf(7)!)).toBe('Bodega Central › Zona A › Ubicación Pasillo A');
    expect(cache.locationPathOf(8)).toBeUndefined();
  });

  it('reads each location once by its id, never the whole warehouse', () => {
    ubicacionService.obtenerPorId.and.callFake(id => of({ ...ubicaciones[0], id }));
    const cache = TestBed.inject(WarehouseCacheService);
    const refs = [7, 7, 8].map(ubicacionId => ({ bodegaId: 1, ubicacionId }));

    cache.ensureLocations(refs);
    cache.ensureLocations(refs);

    expect(ubicacionService.obtenerPorId.calls.allArgs()).toEqual([[7], [8]]);
  });

  it('flags a failure and a location that does not exist', () => {
    options.warehouses.and.returnValue(throwError(() => new Error('down')));
    ubicacionService.obtenerPorId.and.callFake(id => throwError(() => ({ status: id === 9 ? 404 : 500 })));
    const cache = TestBed.inject(WarehouseCacheService);

    cache.loadBodegas();
    cache.ensureLocations([{ bodegaId: 1, ubicacionId: 9 }, { bodegaId: 1, ubicacionId: 10 }]);

    expect(cache.bodegasFailed()).toBeTrue();
    expect(cache.locationState(9).status).toBe('unavailable');
    expect(cache.locationState(10).status).toBe('failed');
  });

  it('takes the locations a search already brought', () => {
    const cache = TestBed.inject(WarehouseCacheService);

    cache.rememberLocations(ubicaciones);

    expect(cache.locationOf(7)?.codigo).toBe('A-01');
    expect(ubicacionService.obtenerPorId).not.toHaveBeenCalled();
  });

  it('lets the user act only on the warehouses they operate, and still names the others', () => {
    branch = 2;
    options.warehouses.and.returnValue(of(bodegas));
    options.transferDestinations.and.returnValue(of([...bodegas, { id: 2, codigo: 'B2', nombre: 'Norte' }]));
    const cache = TestBed.inject(WarehouseCacheService);
    cache.loadBodegas();

    expect(cache.canOperate(1)).toBeTrue();
    expect(cache.canOperate(2)).toBeFalse();
    expect(cache.bodegaById().get(2)?.codigo).toBe('B2');
    expect(cache.bodegaOptions().map(option => option.id)).toEqual([1]);
  });
});
