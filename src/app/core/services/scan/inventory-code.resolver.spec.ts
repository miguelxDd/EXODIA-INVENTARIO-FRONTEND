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
    return destination as { commands: string[]; queryParams?: Record<string, number>; label: string };
  }

  it('opens the structure with the node selected when a shelf is read', () => {
    const destination = resolve({ tipo: 'ESTANTE', id: 12, codigo: 'B1-Z01-P03-E02', descripcion: 'Bodega · Estante E02', bodegaId: 1 });
    expect(destination.commands).toEqual(['/catalogos', 'estructura']);
    expect(destination.queryParams).toEqual({ bodegaId: 1, nodoId: 12 });
    expect(destination.label).toContain('Estante');
  });

  for (const tipo of ['ZONA', 'PASILLO', 'NIVEL'] as const) {
    it(`routes ${tipo} readings to the structure`, () => {
      const destination = resolve({ tipo, id: 3, codigo: 'X', descripcion: 'x', bodegaId: 2 });
      expect(destination.commands).toEqual(['/catalogos', 'estructura']);
    });
  }

  it('keeps sending locations to the locations screen', () => {
    const destination = resolve({ tipo: 'UBICACION', id: 7, codigo: 'U', descripcion: 'u', bodegaId: 1 });
    expect(destination.commands).toEqual(['/catalogos', 'ubicaciones']);
    expect(destination.queryParams).toEqual({ bodegaId: 1, id: 7 });
  });
});
