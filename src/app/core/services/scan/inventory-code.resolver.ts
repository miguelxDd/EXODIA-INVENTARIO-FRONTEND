import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { SCAN_UI } from '@core/constants';
import { InventoryScanResponse, InventoryScanType, ScanDestination } from '@core/models';
import { SessionService } from '../session.service';
import { ScanResolver } from './scan-resolver';
import { InventoryScanService } from './inventory-scan.service';

type DestinationFactory = (reading: InventoryScanResponse) => ScanDestination;

const DESTINATIONS: Readonly<Record<InventoryScanType, DestinationFactory>> = {
  CONTENEDOR: reading => ({
    commands: ['/inventario', 'stock'],
    queryParams: { codigoBarras: reading.codigo },
    label: SCAN_UI.DESTINATIONS.CONTENEDOR,
  }),
  UBICACION: () => ({ commands: ['/catalogos', 'ubicaciones'], label: SCAN_UI.DESTINATIONS.UBICACION }),
  RECEPCION: () => ({ commands: ['/operaciones', 'recepciones'], label: SCAN_UI.DESTINATIONS.RECEPCION }),
  TRANSFERENCIA: () => ({ commands: ['/operaciones', 'transferencias'], label: SCAN_UI.DESTINATIONS.TRANSFERENCIA }),
  PICKING: () => ({ commands: ['/operaciones', 'picking'], label: SCAN_UI.DESTINATIONS.PICKING }),
  CONTEO: () => ({ commands: ['/operaciones', 'conteos'], label: SCAN_UI.DESTINATIONS.CONTEO }),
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
