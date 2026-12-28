import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, of } from 'rxjs';
import { BodegaResponse, UbicacionResponse } from '@core/models';
import { PathSegment, locationPath, nodeChains } from '@core/utils/location-path';
import { StructureService } from './structure.service';
import { BodegaService } from './bodega.service';
import { SessionService } from './session.service';
import { UbicacionService } from './ubicacion.service';
import { warehouseOptions } from '@core/utils/warehouse-branch';

@Injectable({ providedIn: 'root' })
export class WarehouseCacheService {
  private readonly bodegaService = inject(BodegaService);
  private readonly ubicacionService = inject(UbicacionService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly structure = inject(StructureService);
  private readonly requestedTrees = new Set<number>();
  private readonly requestedLocations = new Set<number>();
  private readonly requestedMissing = new Set<number>();
  private company: number | undefined;
  private bodegasRequested = false;

  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly bodegasLoading = signal(false);
  readonly bodegasFailed = signal(false);
  readonly locationsFailed = signal(false);
  readonly failedBodegas = signal<ReadonlySet<number>>(new Set());
  private readonly chainsByBodega = signal<ReadonlyMap<number, ReadonlyMap<number, readonly PathSegment[]>>>(new Map());
  readonly locationsByBodega = signal<ReadonlyMap<number, readonly UbicacionResponse[]>>(new Map());

  // Code of a location outside its bodega's active list; null when not even the API knows it.
  readonly inactiveCodes = signal<ReadonlyMap<number, string | null>>(new Map());

  readonly bodegaById = computed(() => new Map(this.bodegas().map(b => [b.id, b])));
  readonly bodegaOptions = computed(() => warehouseOptions(this.bodegas()));

  // undefined while the bodega's locations are loading or when the location is not among them.
  locationPathOf(ubicacionId: number, bodegaId: number): readonly PathSegment[] | undefined {
    const location = this.locationsByBodega().get(bodegaId)?.find(u => u.id === ubicacionId);
    return location && this.pathOfLocation(location);
  }

  pathOfLocation(location: UbicacionResponse): readonly PathSegment[] {
    return locationPath(location, this.bodegaById().get(location.bodegaId), this.chainsByBodega().get(location.bodegaId));
  }

  nodePathOf(nodeId: number, bodegaId: number): readonly PathSegment[] {
    return this.chainsByBodega().get(bodegaId)?.get(nodeId) ?? [];
  }

  locationsOf(bodegaId: number | null | undefined): readonly UbicacionResponse[] {
    return bodegaId == null ? [] : this.locationsByBodega().get(bodegaId) ?? [];
  }

  loadBodegas(force = false): void {
    this.resetOnCompanyChange();
    if (this.bodegasLoading() || (this.bodegasRequested && !force && !this.bodegasFailed())) return;
    this.bodegasRequested = true;
    this.bodegasLoading.set(true);
    this.bodegasFailed.set(false);
    const company = this.company;
    this.bodegaService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        if (this.company !== company) return;
        this.bodegas.set(list);
        this.bodegasLoading.set(false);
      },
      error: () => {
        this.bodegasFailed.set(true);
        this.bodegasLoading.set(false);
      },
    });
  }

  ensureLocations(bodegaIds: readonly (number | null | undefined)[], force = false): void {
    this.resetOnCompanyChange();
    this.ensureTrees(bodegaIds, force);
    const company = this.company;
    const missing = [...new Set(bodegaIds.filter((id): id is number => id != null))]
      .filter(id => force || !this.requestedLocations.has(id));
    missing.forEach(id => {
      this.requestedLocations.add(id);
      this.ubicacionService.listarPorBodega(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => {
          if (this.company !== company) return;
          this.locationsFailed.set(false);
          this.failedBodegas.update(current => new Set([...current].filter(other => other !== id)));
          this.locationsByBodega.update(current => new Map(current).set(id, list));
        },
        error: () => {
          this.requestedLocations.delete(id);
          this.locationsFailed.set(true);
          this.failedBodegas.update(current => new Set(current).add(id));
        },
      });
    });
  }

  // The list is read again first: a location created after it was cached is not inactive.
  resolveMissing(ubicacionId: number, bodegaId: number, knownCode?: string | null): void {
    if (this.requestedMissing.has(ubicacionId)) return;
    this.requestedMissing.add(ubicacionId);
    const company = this.company;
    forkJoin({
      list: this.ubicacionService.listarPorBodega(bodegaId),
      code: knownCode ? of(knownCode) : this.ubicacionService.obtenerPorId(ubicacionId).pipe(map(u => u.codigo), catchError(() => of(null))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ list, code }) => {
        if (this.company !== company) return;
        this.locationsByBodega.update(current => new Map(current).set(bodegaId, list));
        this.inactiveCodes.update(current => new Map(current).set(ubicacionId, code));
      },
      error: () => {
        this.requestedMissing.delete(ubicacionId);
        this.inactiveCodes.update(current => new Map(current).set(ubicacionId, knownCode ?? null));
      },
    });
  }

  // Without the tree a location still shows its bodega and its own fields, so a failure only allows a later retry.
  ensureTrees(bodegaIds: readonly (number | null | undefined)[], force = false): void {
    this.resetOnCompanyChange();
    const company = this.company;
    [...new Set(bodegaIds.filter((id): id is number => id != null))]
      .filter(id => force || !this.requestedTrees.has(id))
      .forEach(id => {
        this.requestedTrees.add(id);
        this.structure.tree(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: tree => {
            if (this.company === company) this.chainsByBodega.update(current => new Map(current).set(id, nodeChains(tree)));
          },
          error: () => this.requestedTrees.delete(id),
        });
      });
  }

  private resetOnCompanyChange(): void {
    const company = this.session.companyId();
    if (company === this.company) return;
    this.company = company;
    this.requestedLocations.clear();
    this.requestedTrees.clear();
    this.requestedMissing.clear();
    this.inactiveCodes.set(new Map());
    this.chainsByBodega.set(new Map());
    this.failedBodegas.set(new Set());
    this.bodegasRequested = false;
    this.bodegas.set([]);
    this.bodegasFailed.set(false);
    this.bodegasLoading.set(false);
    this.locationsFailed.set(false);
    this.locationsByBodega.set(new Map());
  }
}
