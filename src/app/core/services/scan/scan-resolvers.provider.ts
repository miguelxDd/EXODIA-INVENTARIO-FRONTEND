import { InjectionToken, inject } from '@angular/core';
import { CatalogCodeResolver } from './catalog-code.resolver';
import { DteCodeResolver, PurchaseOrderCodeResolver, SaleCodeResolver } from './document-code.resolvers';
import { InventoryCodeResolver } from './inventory-code.resolver';
import { Gs1ScanResolver } from './gs1-scan.resolver';
import type { ScanResolver } from './scan-resolver';

// The token builds its own list so the resolvers load with the first screen that scans, not at startup.
// Order matters: GS1 readings, then local patterns answer without network, then Inventario, then Catálogo.
export const SCAN_RESOLVERS = new InjectionToken<readonly ScanResolver[]>('SCAN_RESOLVERS', {
  providedIn: 'root',
  factory: () => [
    inject(Gs1ScanResolver),
    inject(PurchaseOrderCodeResolver),
    inject(SaleCodeResolver),
    inject(DteCodeResolver),
    inject(InventoryCodeResolver),
    inject(CatalogCodeResolver),
  ],
});
