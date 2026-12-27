import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { InventoryScanResponse } from '@core/models';
import { SessionService } from '../session.service';
import { InventoryCodeResolver } from './inventory-code.resolver';
import { InventoryScanService } from './inventory-scan.service';

describe('InventoryCodeResolver', () => {
  function resolve(reading: InventoryScanResponse) {
    TestBed.configureTestingModule({
      providers: [
        { provide: InventoryScanService, useValue: { read: () => of(reading) } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    let destination: unknown;
    TestBed.inject(InventoryCodeResolver).resolve(reading.codigo).subscribe(d => (destination = d));
    return destination as { commands: string[]; queryParams?: Record<string, number | string>; label: string };
  }

  it('opens the stock of a shelf when its label is read', () => {
    const destination = resolve({ tipo: 'ESTANTE', id: 12, codigo: 'B1-Z01-P03-E02', descripcion: 'Bodega · Estante E02', bodegaId: 1 });
    expect(destination.commands).toEqual(['/inventario', 'existencias']);
    expect(destination.queryParams).toEqual(jasmine.objectContaining({ tipo: 'ESTANTE', id: 12 }));
    expect(destination.label).toContain('Estante');
  });

  for (const tipo of ['BODEGA', 'ZONA', 'PASILLO', 'NIVEL', 'UBICACION', 'LOTE'] as const) {
    it(`routes ${tipo} readings to the stock by location`, () => {
      const destination = resolve({ tipo, id: 3, codigo: 'X', descripcion: 'x', bodegaId: 2 });
      expect(destination.commands).toEqual(['/inventario', 'existencias']);
    });
  }

  it('keeps sending containers to the stock screen', () => {
    const destination = resolve({ tipo: 'CONTENEDOR', id: 7, codigo: 'C7', descripcion: 'c', bodegaId: 1 });
    expect(destination.commands).toEqual(['/inventario', 'stock']);
  });
});
