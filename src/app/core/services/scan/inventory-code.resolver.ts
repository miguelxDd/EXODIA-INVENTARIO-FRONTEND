import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { SCAN_UI } from '@core/constants';
import { InventoryScanResponse, InventoryScanType, ScanDestination } from '@core/models';
import { SessionService } from '../session.service';
import { ScanResolver } from './scan-resolver';
import { InventoryScanService } from './inventory-scan.service';

type DestinationFactory = (reading: InventoryScanResponse) => ScanDestination;

function documentDestination(section: string, reading: InventoryScanResponse, label: string): ScanDestination {
  return { commands: ['/operaciones', section], queryParams: { id: reading.id }, label: `${label} ${reading.codigo}` };
}

const DESTINATIONS: Readonly<Record<InventoryScanType, DestinationFactory>> = {
  CONTENEDOR: reading => ({
    commands: ['/inventario', 'stock'],
    queryParams: { codigoBarras: reading.codigo },
    label: SCAN_UI.DESTINATIONS.CONTENEDOR,
  }),
  UBICACION: reading => ({
    commands: ['/catalogos', 'ubicaciones'],
    queryParams: reading.bodegaId ? { bodegaId: reading.bodegaId, id: reading.id } : undefined,
    label: SCAN_UI.DESTINATIONS.UBICACION,
  }),
  RECEPCION: reading => documentDestination('recepciones', reading, SCAN_UI.DESTINATIONS.RECEPCION),
  TRANSFERENCIA: reading => documentDestination('transferencias', reading, SCAN_UI.DESTINATIONS.TRANSFERENCIA),
  PICKING: reading => documentDestination('picking', reading, SCAN_UI.DESTINATIONS.PICKING),
  CONTEO: reading => documentDestination('conteos', reading, SCAN_UI.DESTINATIONS.CONTEO),
};

@Injectable({ providedIn: 'root' })
export class InventoryCodeResolver implements ScanResolver {
  private readonly lookup = inject(InventoryScanService);
  private readonly session = inject(SessionService);

  isAvailable(): boolean { return this.session.can('inventario'); }

  resolve(code: string): Observable<ScanDestination | null> {
    return this.lookup.read(code).pipe(map(reading => DESTINATIONS[reading.tipo]?.(reading) ?? null));
  }
}
