import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BodegaResponse, UbicacionResponse } from '@core/models';
import { PathSegment, locationPath, nodeChains } from '@core/utils/location-path';
import { StructureService } from './structure.service';
import { ScopeOptionsService } from './scope-options.service';
import { SessionService } from './session.service';
import { LocationCacheService } from './location-cache.service';
import type { RefState } from './ref-cache';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { hasCompanyScope } from '@core/utils/scope-options';

@Injectable({ providedIn: 'root' })
export class WarehouseCacheService {
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly locations = inject(LocationCacheService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly structure = inject(StructureService);
  private readonly requestedTrees = new Set<number>();
  private context: string | undefined;
  private bodegasRequested = false;

  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly bodegasLoading = signal(false);
  readonly bodegasFailed = signal(false);
  // Warehouses the user does not operate, only to name them.
  private readonly others = signal<BodegaResponse[]>([]);
  private readonly chainsByBodega = signal<ReadonlyMap<number, ReadonlyMap<number, readonly PathSegment[]>>>(new Map());

  readonly bodegaById = computed(() => new Map([...this.others(), ...this.bodegas()].map(b => [b.id, b])));
  private readonly operableIds = computed(() => new Set(this.bodegas().map(b => b.id)));
  readonly bodegaOptions = computed(() => warehouseOptions(this.bodegas()));

  /** Whether the user may act on a warehouse. When that cannot be told, the server decides. */
  canOperate(bodegaId: number): boolean {
    return !this.narrowed() || this.bodegasFailed() || this.operableIds().has(bodegaId);
  }

  locationOf(ubicacionId: number): UbicacionResponse | undefined {
    return this.locations.entries().get(ubicacionId) ?? undefined;
  }

  locationState(ubicacionId: number): RefState<UbicacionResponse> {
    return this.locations.state(ubicacionId);
  }

  // undefined while the location is loading or when it cannot be read.
  locationPathOf(ubicacionId: number): readonly PathSegment[] | undefined {
    const location = this.locationOf(ubicacionId);
    return location && this.pathOfLocation(location);
  }

  pathOfLocation(location: UbicacionResponse): readonly PathSegment[] {
    return locationPath(location, this.bodegaById().get(location.bodegaId), this.chainsByBodega().get(location.bodegaId));
  }

  nodePathOf(nodeId: number, bodegaId: number): readonly PathSegment[] {
    return this.chainsByBodega().get(bodegaId)?.get(nodeId) ?? [];
  }

  loadBodegas(force = false): void {
    this.resetOnContextChange();
    if (this.bodegasLoading() || (this.bodegasRequested && !force && !this.bodegasFailed())) return;
    this.bodegasRequested = true;
    this.bodegasLoading.set(true);
    this.bodegasFailed.set(false);
    const context = this.context;
    this.loadOthers(context);
    this.scopeOptions.warehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        if (this.context !== context) return;
        this.bodegas.set(list);
        this.bodegasLoading.set(false);
      },
      error: () => {
        this.bodegasFailed.set(true);
        this.bodegasLoading.set(false);
      },
    });
  }

  ensureLocations(refs: readonly { readonly bodegaId: number; readonly ubicacionId?: number | null }[]): void {
    const placed = refs.filter(r => r.ubicacionId != null);
    this.ensureTrees(placed.map(r => r.bodegaId));
    this.locations.ensure(placed.map(r => r.ubicacionId!));
  }

  rememberLocations(list: readonly UbicacionResponse[]): void {
    this.ensureTrees(list.map(u => u.bodegaId));
    this.locations.put(list.map(u => [u.id, u] as const));
  }

  retryLocation(ubicacionId: number, bodegaId: number): void {
    this.ensureTrees([bodegaId], true);
    this.locations.retry(ubicacionId);
  }

  // After the structure or a location changes.
  refreshLocations(bodegaId: number): void {
    this.ensureTrees([bodegaId], true);
    this.locations.reload();
  }

  // Without the tree a location still shows its bodega and its own fields, so a failure only allows a later retry.
  ensureTrees(bodegaIds: readonly (number | null | undefined)[], force = false): void {
    this.resetOnContextChange();
    const context = this.context;
    [...new Set(bodegaIds.filter((id): id is number => id != null))]
      .filter(id => force || !this.requestedTrees.has(id))
      .forEach(id => {
        this.requestedTrees.add(id);
        this.structure.tree(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: tree => {
            if (this.context === context) this.chainsByBodega.update(current => new Map(current).set(id, nodeChains(tree)));
          },
          error: () => this.requestedTrees.delete(id),
        });
      });
  }

  private narrowed(): boolean {
    return this.session.branchId() !== null || !hasCompanyScope(this.session.scope());
  }

  private loadOthers(context: string | undefined): void {
    if (!this.narrowed() || !this.session.can('inventario.bodega.consultar')) return;
    this.scopeOptions.transferDestinations().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { if (this.context === context) this.others.set(list); },
      error: () => undefined,
    });
  }

  private resetOnContextChange(): void {
    const context = this.session.contextKey();
    if (context === this.context) return;
    this.context = context;
    this.requestedTrees.clear();
    this.chainsByBodega.set(new Map());
    this.bodegasRequested = false;
    this.bodegas.set([]);
    this.others.set([]);
    this.bodegasFailed.set(false);
    this.bodegasLoading.set(false);
  }
}
