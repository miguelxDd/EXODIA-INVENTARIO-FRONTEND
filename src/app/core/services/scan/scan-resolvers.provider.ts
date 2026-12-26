import { Provider } from '@angular/core';
import { CatalogCodeResolver } from './catalog-code.resolver';
import { DteCodeResolver, PurchaseOrderCodeResolver, SaleCodeResolver } from './document-code.resolvers';
import { InventoryCodeResolver } from './inventory-code.resolver';
import { SCAN_RESOLVERS } from './scan-resolver';

// Order matters: local patterns answer without network, then Inventario, then Catálogo.
export function provideScanResolvers(): Provider[] {
  return [
    PurchaseOrderCodeResolver,
    SaleCodeResolver,
    DteCodeResolver,
    InventoryCodeResolver,
    CatalogCodeResolver,
  ].map(useExisting => ({ provide: SCAN_RESOLVERS, useExisting, multi: true }));
}
