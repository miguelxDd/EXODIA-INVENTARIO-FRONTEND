import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BodegaResponse, UbicacionResponse } from '@core/models';
import { BodegaService } from './bodega.service';
import { SessionService } from './session.service';
import { UbicacionService } from './ubicacion.service';
import { WarehouseCacheService } from './warehouse-cache.service';

describe('WarehouseCacheService', () => {
  const bodegas: BodegaResponse[] = [{ id: 1, codigo: 'B1', nombre: 'Central' }];
  const ubicaciones: UbicacionResponse[] = [{ id: 7, bodegaId: 1, codigo: 'A-01', nombre: 'Pasillo A' }];
  let bodegaService: jasmine.SpyObj<BodegaService>;
  let ubicacionService: jasmine.SpyObj<UbicacionService>;

  beforeEach(() => {
    bodegaService = jasmine.createSpyObj('BodegaService', ['listar']);
    ubicacionService = jasmine.createSpyObj('UbicacionService', ['listarPorBodega']);
    TestBed.configureTestingModule({
      providers: [
        { provide: BodegaService, useValue: bodegaService },
        { provide: UbicacionService, useValue: ubicacionService },
        { provide: SessionService, useValue: { companyId: () => 1 } },
      ],
    });
  });

  it('resolves bodega and location labels and falls back to the id', () => {
    bodegaService.listar.and.returnValue(of(bodegas));
    ubicacionService.listarPorBodega.and.returnValue(of(ubicaciones));
    const cache = TestBed.inject(WarehouseCacheService);
    cache.loadBodegas();
    cache.ensureLocations([1]);
    expect(cache.bodegaLabel(1)).toBe('B1 · Central');
    expect(cache.bodegaLabel(2)).toBe('#2');
    expect(cache.locationLabel(7)).toBe('A-01 · Pasillo A');
    expect(cache.locationLabel(null)).toBe('-');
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
});
