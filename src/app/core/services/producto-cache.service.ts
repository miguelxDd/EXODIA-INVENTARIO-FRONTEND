import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, from, map, mergeMap, tap } from 'rxjs';
import { ProductoResponse } from '@core/models';
import { ProductoService } from './producto.service';
import { SessionService } from './session.service';

export interface ProductoRef {
  sku: string;
  nombre: string;
}

const RETRY_COOLDOWN_MS = 30_000;

// null marks an id that Catalogo could not resolve, so it is not requested again.
type CacheEntry = ProductoRef | null;

@Injectable({ providedIn: 'root' })
export class ProductoCacheService {
  private readonly productos = inject(ProductoService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requested = new Set<number>();
  private readonly retryAfter = new Map<number, number>();
  private company: number | undefined;

  readonly entries = signal<ReadonlyMap<number, CacheEntry>>(new Map());

  get available(): boolean {
    return this.session.canReadCatalog();
  }

  ensure(ids: readonly number[]): void {
    if (!this.available) return;
    const company = this.session.companyId();
    if (company !== this.company) {
      this.company = company;
      this.requested.clear();
      this.retryAfter.clear();
      this.entries.set(new Map());
    }
    const now = Date.now();
    const missing = [...new Set(ids)].filter(id => !this.requested.has(id) && (this.retryAfter.get(id) ?? 0) <= now);
    if (missing.length === 0) return;
    missing.forEach(id => this.requested.add(id));
    from(missing).pipe(
      mergeMap(id => this.productos.obtenerPorId(id).pipe(
        map((p: ProductoResponse) => [id, { sku: p.sku, nombre: p.nombre }] as const),
        catchError(error => {
          // 403 and 404 are cached as unresolved; 5xx and network errors wait out a cooldown before retrying.
          const status = (error as { status?: number })?.status;
          if (status === 404 || status === 403) return [[id, null] as const];
          this.requested.delete(id);
          this.retryAfter.set(id, Date.now() + RETRY_COOLDOWN_MS);
          return EMPTY;
        }),
      ), 4),
      // A response for a previous company must not leak into the new one.
      tap(([id, entry]) => this.company === company && this.entries.update(current => new Map(current).set(id, entry))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }
}
