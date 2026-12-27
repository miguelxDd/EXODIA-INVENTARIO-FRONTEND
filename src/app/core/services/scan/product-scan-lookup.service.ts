import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { ProductoResponse } from '@core/models';
import { Gs1Data, gs1Data } from '@core/utils/gs1';
import { ProductoService } from '../producto.service';
import { ReaderPreferencesService } from './reader-preferences.service';
import { isUnknownCodeError } from './scan-errors';

export type ProductLookup =
  | { readonly status: 'found'; readonly product: ProductoResponse; readonly data?: Gs1Data }
  | { readonly status: 'inactive'; readonly product: ProductoResponse }
  | { readonly status: 'not-found' }
  | { readonly status: 'failed' };

@Injectable({ providedIn: 'root' })
export class ProductScanLookupService {
  private readonly products = inject(ProductoService);
  private readonly reader = inject(ReaderPreferencesService);

  find(code: string): Observable<ProductLookup> {
    const reading = this.reader.parse(code);
    const data = reading ? gs1Data(reading) : undefined;
    return this.products.porCodigo(code.trim()).pipe(
      map((product): ProductLookup => product.activo
        ? { status: 'found', product, ...(data && { data }) }
        : { status: 'inactive', product }),
      catchError((error): Observable<ProductLookup> =>
        of(isUnknownCodeError(error) ? { status: 'not-found' } : { status: 'failed' })),
    );
  }
}
