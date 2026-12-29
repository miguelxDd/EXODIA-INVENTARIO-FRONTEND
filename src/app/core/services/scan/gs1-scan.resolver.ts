import { Injectable, inject } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { ScanDestination } from '@core/models';
import { Gs1Data, gs1Data } from '@core/utils/gs1';
import { gs1Summary } from '@core/utils/gs1-summary';
import { ProductoService } from '../producto.service';
import { SessionService } from '../session.service';
import { CatalogCodeResolver } from './catalog-code.resolver';
import { INVENTORY_DESTINATIONS } from './inventory-code.resolver';
import { InventoryScanService } from './inventory-scan.service';
import { ReaderPreferencesService } from './reader-preferences.service';
import { ScanResolver } from './scan-resolver';

@Injectable({ providedIn: 'root' })
export class Gs1ScanResolver implements ScanResolver {
  private readonly inventory = inject(InventoryScanService);
  private readonly products = inject(ProductoService);
  private readonly catalog = inject(CatalogCodeResolver);
  private readonly session = inject(SessionService);
  private readonly reader = inject(ReaderPreferencesService);

  isAvailable(): boolean { return this.session.can('inventario.stock.consultar') || this.catalog.isAvailable(); }

  resolve(code: string): Observable<ScanDestination | null> {
    const reading = this.reader.parse(code);
    if (!reading) return of(null);
    const data = gs1Data(reading);
    const article = reading.gtin ?? reading.contentGtin;
    // Inventario knows the container of an SSCC and whether the lot of a GTIN already exists.
    if ((reading.sscc || article) && this.session.can('inventario.stock.consultar')) {
      return this.inventory.read(reading.readable).pipe(map(found => {
        const destination = INVENTORY_DESTINATIONS[found.tipo]?.(found);
        return destination ? withData(destination, data) : null;
      }));
    }
    if (reading.gtin && this.catalog.isAvailable()) {
      return this.products.porCodigo(reading.gtin).pipe(
        map(product => withData(this.catalog.destination(product), data)));
    }
    return of(null);
  }
}

function withData(destination: ScanDestination, data: Gs1Data | undefined): ScanDestination {
  return data ? { ...destination, label: `${destination.label} · ${gs1Summary(data)}`, data } : destination;
}
