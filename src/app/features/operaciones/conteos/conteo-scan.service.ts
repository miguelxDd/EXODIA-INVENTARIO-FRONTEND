import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ContenedorStockResponse, ConteoFisicoResponse, ProductoResponse } from '@core/models';
import {
  ContenedorCacheService, InventoryScanService, ProductScanLookupService, SessionService,
  UnidadService,
} from '@core/services';
import { Gs1Data, gs1Data } from '@core/utils/gs1';
import { ReaderPreferencesService } from '@core/services/scan/reader-preferences.service';
import { isUnknownCodeError } from '@core/services/scan/scan-errors';

export type CountReading =
  | {
    readonly status: 'container'; readonly containerId: number; readonly code: string;
    // Units the reading adds: those of a presentation (named) or the GS1 quantity.
    readonly presentation?: { readonly name?: string; readonly factor: number; readonly unit: string };
    readonly data?: Gs1Data;
  }
  | { readonly status: 'other-unit'; readonly code: string; readonly presentation: string }
  | { readonly status: 'inactive'; readonly label: string }
  | { readonly status: 'registered'; readonly code: string }
  | { readonly status: 'other-warehouse'; readonly code: string }
  | { readonly status: 'no-stock'; readonly sku: string }
  | { readonly status: 'no-batch'; readonly sku: string; readonly batch: string }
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
  private readonly reader = inject(ReaderPreferencesService);
  private readonly units = inject(UnidadService);

  read(code: string, count: ConteoFisicoResponse): Observable<CountReading> {
    const gs1 = this.reader.parse(code);
    // A GTIN names a product: there is no container to ask Inventario for.
    const reading$ = gs1?.gtin
      ? this.readProduct(code, count, gs1Data(gs1))
      : this.inventory.read(code).pipe(
        switchMap((reading): Observable<CountReading> => {
          if (reading.tipo === 'PRODUCTO') return this.readProduct(code, count);
          if (reading.tipo !== 'CONTENEDOR') return of({ status: 'unsupported' });
          if (reading.bodegaId !== undefined && reading.bodegaId !== count.bodegaId) {
            return of({ status: 'other-warehouse', code: reading.codigo });
          }
          return of(this.container(reading.id, reading.codigo, count));
        }),
        catchError(error => isUnknownCodeError(error) ? this.readProduct(code, count) : throwError(() => error)),
      );
    return reading$.pipe(catchError((): Observable<CountReading> => of({ status: 'failed' })));
  }

  private readProduct(code: string, count: ConteoFisicoResponse, data?: Gs1Data): Observable<CountReading> {
    if (!this.session.can('catalogo.producto.consultar')) return of({ status: 'unsupported' });
    return this.products.find(code).pipe(switchMap((result): Observable<CountReading> => {
      if (result.status === 'failed') return of({ status: 'failed' });
      if (result.status !== 'found') return of({ status: 'unsupported' });
      const { sku, id, presentacion } = result.product;
      if (presentacion && !presentacion.activo) return of({ status: 'inactive', label: `${sku} · ${presentacion.nombre}` });
      return this.containers.load(count.bodegaId, id).pipe(switchMap((all): Observable<CountReading> => {
        const batch = data?.batch;
        const list = batch === undefined ? all : all.filter(c => c.numeroLote === batch);
        if (all.length === 0) return of({ status: 'no-stock', sku });
        if (list.length === 0) return of({ status: 'no-batch', sku, batch: batch! });
        if (list.length > 1) return of({ status: 'many', sku, total: list.length });
        const found = this.container(list[0].contenedorId, list[0].codigoBarras, count);
        if (found.status !== 'container') return of(found);
        const reading = data ? { ...found, data } : found;
        const factor = data?.quantity ?? presentacion?.factor;
        return factor === undefined
          ? of(reading)
          : this.inBaseUnits(reading, list[0], result.product, factor);
      }));
    }));
  }

  // A container is counted in its own unit: the factor only applies when that unit is the base one.
  private inBaseUnits(
    reading: CountReading & { status: 'container' }, stock: ContenedorStockResponse, product: ProductoResponse,
    factor: number,
  ): Observable<CountReading> {
    const name = product.presentacion?.nombre;
    if (stock.unidadId !== product.unidadBaseId) {
      return of({ status: 'other-unit', code: reading.code, presentation: name ?? product.sku });
    }
    return this.units.listar().pipe(
      map(units => units.find(u => u.id === product.unidadBaseId)?.nombre),
      catchError(() => of(undefined)),
      map((unit): CountReading => ({
        ...reading, presentation: { ...(name && { name }), factor, unit: unit ?? CATALOGO_UI.UNIT_PICKER.BASE_FALLBACK },
      })),
    );
  }

  private container(containerId: number, code: string, count: ConteoFisicoResponse): CountReading {
    return count.lineas.some(line => line.contenedorId === containerId && line.cantidadContada != null)
      ? { status: 'registered', code }
      : { status: 'container', containerId, code };
  }
}
