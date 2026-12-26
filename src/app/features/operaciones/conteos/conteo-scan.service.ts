import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';
import { ConteoFisicoResponse } from '@core/models';
import {
  ContenedorCacheService, InventoryScanService, ProductScanLookupService, SessionService,
} from '@core/services';
import { isUnknownCodeError } from '@core/services/scan/scan-errors';

export type CountReading =
  | { readonly status: 'container'; readonly containerId: number; readonly code: string }
  | { readonly status: 'registered'; readonly code: string }
  | { readonly status: 'other-warehouse'; readonly code: string }
  | { readonly status: 'no-stock'; readonly sku: string }
  | { readonly status: 'many'; readonly sku: string; readonly total: number }
  | { readonly status: 'unsupported' }
  | { readonly status: 'failed' };

// A container code counts directly; a product code counts when it sits in exactly one container of the warehouse.
@Injectable({ providedIn: 'root' })
export class CountScanService {
  private readonly inventory = inject(InventoryScanService);
  private readonly products = inject(ProductScanLookupService);
  private readonly containers = inject(ContenedorCacheService);
  private readonly session = inject(SessionService);

  read(code: string, count: ConteoFisicoResponse): Observable<CountReading> {
    return this.inventory.read(code).pipe(
      map((reading): CountReading => {
        if (reading.tipo !== 'CONTENEDOR') return { status: 'unsupported' };
        if (reading.bodegaId !== undefined && reading.bodegaId !== count.bodegaId) {
          return { status: 'other-warehouse', code: reading.codigo };
        }
        return this.container(reading.id, reading.codigo, count);
      }),
      catchError(error => isUnknownCodeError(error) ? this.readProduct(code, count) : throwError(() => error)),
      catchError((): Observable<CountReading> => of({ status: 'failed' })),
    );
  }

  private readProduct(code: string, count: ConteoFisicoResponse): Observable<CountReading> {
    if (!this.session.canReadCatalog()) return of({ status: 'unsupported' });
    return this.products.find(code).pipe(switchMap((result): Observable<CountReading> => {
      if (result.status === 'failed') return of({ status: 'failed' });
      if (result.status !== 'found') return of({ status: 'unsupported' });
      const { sku, id } = result.product;
      return this.containers.load(count.bodegaId, id).pipe(map((list): CountReading => {
        if (list.length === 0) return { status: 'no-stock', sku };
        if (list.length > 1) return { status: 'many', sku, total: list.length };
        return this.container(list[0].contenedorId, list[0].codigoBarras, count);
      }));
    }));
  }

  private container(containerId: number, code: string, count: ConteoFisicoResponse): CountReading {
    return count.lineas.some(line => line.contenedorId === containerId)
      ? { status: 'registered', code }
      : { status: 'container', containerId, code };
  }
}
