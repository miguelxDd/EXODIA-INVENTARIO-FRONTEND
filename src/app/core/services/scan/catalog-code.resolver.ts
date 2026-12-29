import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { SCAN_UI } from '@core/constants';
import { ProductoResponse, ScanDestination } from '@core/models';
import { ProductoService } from '../producto.service';
import { SessionService } from '../session.service';
import { ScanResolver } from './scan-resolver';

@Injectable({ providedIn: 'root' })
export class CatalogCodeResolver implements ScanResolver {
  private readonly products = inject(ProductoService);
  private readonly session = inject(SessionService);

  isAvailable(): boolean { return this.session.can('catalogo.producto.consultar'); }

  resolve(code: string): Observable<ScanDestination | null> {
    return this.products.porCodigo(code).pipe(map(product => this.destination(product)));
  }

  destination(product: Pick<ProductoResponse, 'id' | 'sku'>): ScanDestination {
    return this.session.can('inventario.stock.consultar')
      ? { commands: ['/inventario', 'stock'], queryParams: { productoId: product.id }, label: SCAN_UI.DESTINATIONS.PRODUCT_STOCK }
      : { commands: ['/catalogo', 'productos'], queryParams: { texto: product.sku }, label: SCAN_UI.DESTINATIONS.PRODUCT_CARD };
  }
}
