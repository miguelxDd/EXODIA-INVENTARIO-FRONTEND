import { Injectable, inject } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { ScanDestination } from '@core/models';
import { Gs1Data, gs1Data, parseGs1 } from '@core/utils/gs1';
import { gs1Summary } from '@core/utils/gs1-summary';
import { ProductoService } from '../producto.service';
import { SessionService } from '../session.service';
import { CatalogCodeResolver } from './catalog-code.resolver';
import { INVENTORY_DESTINATIONS } from './inventory-code.resolver';
import { InventoryScanService } from './inventory-scan.service';
import { ScanResolver } from './scan-resolver';

@Injectable({ providedIn: 'root' })
export class Gs1ScanResolver implements ScanResolver {
  private readonly inventory = inject(InventoryScanService);
  private readonly products = inject(ProductoService);
  private readonly catalog = inject(CatalogCodeResolver);
  private readonly session = inject(SessionService);

  isAvailable(): boolean { return this.session.can('inventario') || this.catalog.isAvailable(); }

  resolve(code: string): Observable<ScanDestination | null> {
    const reading = parseGs1(code);
    if (reading?.sscc && this.session.can('inventario')) {
      return this.inventory.read(reading.sscc).pipe(map(found => found.tipo === 'CONTENEDOR'
        ? withData(INVENTORY_DESTINATIONS.CONTENEDOR(found), gs1Data(reading))
        : null));
    }
    if (reading?.gtin && this.catalog.isAvailable()) {
      return this.products.porCodigo(reading.gtin).pipe(
        map(product => withData(this.catalog.destination(product), gs1Data(reading))));
    }
    return of(null);
  }
}

function withData(destination: ScanDestination, data: Gs1Data | undefined): ScanDestination {
  return data ? { ...destination, label: `${destination.label} · ${gs1Summary(data)}`, data } : destination;
}
