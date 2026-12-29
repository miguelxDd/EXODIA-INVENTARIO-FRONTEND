import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { SCAN_UI, SCOPE_TYPE_LABELS } from '@core/constants';
import { InventoryScanResponse, InventoryScanType, ScanDestination, ScopeType } from '@core/models';
import { SessionService } from '../session.service';
import { ScanResolver } from './scan-resolver';
import { InventoryScanService } from './inventory-scan.service';

type DestinationFactory = (reading: InventoryScanResponse) => ScanDestination;

function documentDestination(section: string, reading: InventoryScanResponse, label: string): ScanDestination {
  return { commands: ['/operaciones', section], queryParams: { id: reading.id }, label: `${label} ${reading.codigo}` };
}

function scopeDestination(type: ScopeType, reading: InventoryScanResponse): ScanDestination {
  return {
    commands: ['/inventario', 'existencias'],
    queryParams: { tipo: type, id: reading.id },
    label: SCAN_UI.DESTINATIONS.SCOPE(SCOPE_TYPE_LABELS[type], reading.codigo),
  };
}

export const INVENTORY_DESTINATIONS: Readonly<Record<InventoryScanType, DestinationFactory>> = {
  CONTENEDOR: reading => ({
    commands: ['/inventario', 'stock'],
    queryParams: { codigoBarras: reading.codigo },
    label: SCAN_UI.DESTINATIONS.CONTENEDOR,
  }),
  UBICACION: reading => scopeDestination('UBICACION', reading),
  RECEPCION: reading => documentDestination('recepciones', reading, SCAN_UI.DESTINATIONS.RECEPCION),
  TRANSFERENCIA: reading => documentDestination('transferencias', reading, SCAN_UI.DESTINATIONS.TRANSFERENCIA),
  PICKING: reading => documentDestination('picking', reading, SCAN_UI.DESTINATIONS.PICKING),
  CONTEO: reading => documentDestination('conteos', reading, SCAN_UI.DESTINATIONS.CONTEO),
  ZONA: reading => scopeDestination('ZONA', reading),
  PASILLO: reading => scopeDestination('PASILLO', reading),
  ESTANTE: reading => scopeDestination('ESTANTE', reading),
  NIVEL: reading => scopeDestination('NIVEL', reading),
  BODEGA: reading => scopeDestination('BODEGA', reading),
  LOTE: reading => scopeDestination('LOTE', reading),
  PRODUCTO: reading => ({
    commands: ['/inventario', 'stock'],
    queryParams: { productoId: reading.productoId ?? reading.id },
    label: SCAN_UI.DESTINATIONS.PRODUCT_STOCK,
  }),
};

@Injectable({ providedIn: 'root' })
export class InventoryCodeResolver implements ScanResolver {
  private readonly lookup = inject(InventoryScanService);
  private readonly session = inject(SessionService);

  isAvailable(): boolean { return this.session.can('inventario.stock.consultar'); }

  resolve(code: string): Observable<ScanDestination | null> {
    return this.lookup.read(code).pipe(map(reading => INVENTORY_DESTINATIONS[reading.tipo]?.(reading) ?? null));
  }
}
