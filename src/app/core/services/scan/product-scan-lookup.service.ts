import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { ProductoResponse } from '@core/models';
import { ProductoService } from '../producto.service';
import { isUnknownCodeError } from './scan-errors';

export type ProductLookup =
  | { readonly status: 'found'; readonly product: ProductoResponse }
  | { readonly status: 'inactive'; readonly product: ProductoResponse }
  | { readonly status: 'not-found' }
  | { readonly status: 'failed' };

@Injectable({ providedIn: 'root' })
export class ProductScanLookupService {
  private readonly products = inject(ProductoService);

  find(code: string): Observable<ProductLookup> {
    return this.products.porCodigo(code.trim()).pipe(
      map((product): ProductLookup => product.activo ? { status: 'found', product } : { status: 'inactive', product }),
      catchError((error): Observable<ProductLookup> =>
        of(isUnknownCodeError(error) ? { status: 'not-found' } : { status: 'failed' })),
    );
  }
}
