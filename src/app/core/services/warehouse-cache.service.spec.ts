import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BodegaResponse, NodoResponse, UbicacionResponse } from '@core/models';
import { pathText } from '@core/utils/location-path';
import { BodegaService } from './bodega.service';
import { SessionService } from './session.service';
import { StructureService } from './structure.service';
import { UbicacionService } from './ubicacion.service';
import { WarehouseCacheService } from './warehouse-cache.service';

describe('WarehouseCacheService', () => {
  const bodegas: BodegaResponse[] = [{ id: 1, codigo: 'B1', nombre: 'Central' }];
  const ubicaciones: UbicacionResponse[] = [{ id: 7, bodegaId: 1, codigo: 'A-01', nombre: 'Pasillo A' }];
  let bodegaService: jasmine.SpyObj<BodegaService>;
  let ubicacionService: jasmine.SpyObj<UbicacionService>;
  let structureService: jasmine.SpyObj<StructureService>;

  beforeEach(() => {
    bodegaService = jasmine.createSpyObj('BodegaService', ['listar']);
    ubicacionService = jasmine.createSpyObj('UbicacionService', ['listarPorBodega', 'obtenerPorId']);
    structureService = jasmine.createSpyObj('StructureService', ['tree']);
    structureService.tree.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: BodegaService, useValue: bodegaService },
        { provide: UbicacionService, useValue: ubicacionService },
        { provide: StructureService, useValue: structureService },
        { provide: SessionService, useValue: { companyId: () => 1 } },
      ],
    });
  });

  it('names the path of a location and offers bodegas as code and name', () => {
    bodegaService.listar.and.returnValue(of(bodegas));
    ubicacionService.listarPorBodega.and.returnValue(of([{ ...ubicaciones[0], nodoId: 5 }]));
    structureService.tree.and.returnValue(of([{
      nodo: { id: 5, bodegaId: 1, tipo: 'ZONA', segmento: 'Z01', codigo: 'Z01', nombre: 'Zona A' } as NodoResponse, ubicaciones: 1, hijos: [],
    }]));
    const cache = TestBed.inject(WarehouseCacheService);
    cache.loadBodegas();
    cache.ensureLocations([1]);

    expect(cache.bodegaOptions()).toEqual([{ id: 1, label: 'B1 · Central' }]);
    expect(pathText(cache.locationPathOf(7, 1)!)).toBe('Bodega Central › Zona A › Ubicación Pasillo A');
    expect(cache.locationPathOf(8, 1)).toBeUndefined();
  });

  it('requests each bodega once and flags a failure', () => {
    bodegaService.listar.and.returnValue(throwError(() => new Error('down')));
    ubicacionService.listarPorBodega.and.returnValue(of(ubicaciones));
    const cache = TestBed.inject(WarehouseCacheService);
    cache.loadBodegas();
    expect(cache.bodegasFailed()).toBeTrue();
    cache.ensureLocations([1]);
    cache.ensureLocations([1]);
    expect(ubicacionService.listarPorBodega).toHaveBeenCalledTimes(1);
  });

  it('names a location missing from the active list by its code', () => {
    ubicacionService.listarPorBodega.and.returnValue(of(ubicaciones));
    ubicacionService.obtenerPorId.and.returnValue(of({ ...ubicaciones[0], id: 9, codigo: 'A-99' }));
    const cache = TestBed.inject(WarehouseCacheService);
    cache.ensureLocations([1]);
    cache.resolveMissing(9, 1);
    cache.resolveMissing(9, 1);

    expect(cache.inactiveCodes().get(9)).toBe('A-99');
    expect(ubicacionService.obtenerPorId).toHaveBeenCalledTimes(1);
  });

  it('does not ask for a code the screen already has', () => {
    ubicacionService.listarPorBodega.and.returnValue(of(ubicaciones));
    const cache = TestBed.inject(WarehouseCacheService);
    cache.ensureLocations([1]);
    cache.resolveMissing(9, 1, 'A-99');

    expect(cache.inactiveCodes().get(9)).toBe('A-99');
    expect(ubicacionService.obtenerPorId).not.toHaveBeenCalled();
  });
});
