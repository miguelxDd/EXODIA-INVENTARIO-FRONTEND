import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BodegaResponse, UbicacionResponse } from '@core/models';
import { BodegaService } from './bodega.service';
import { SessionService } from './session.service';
import { UbicacionService } from './ubicacion.service';

const EMPTY_VALUE = '-';

@Injectable({ providedIn: 'root' })
export class WarehouseCacheService {
  private readonly bodegaService = inject(BodegaService);
  private readonly ubicacionService = inject(UbicacionService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requestedLocations = new Set<number>();
  private company: number | undefined;
  private bodegasRequested = false;

  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly bodegasLoading = signal(false);
  readonly bodegasFailed = signal(false);
  readonly locationsFailed = signal(false);
  readonly locationsByBodega = signal<ReadonlyMap<number, readonly UbicacionResponse[]>>(new Map());

  private readonly bodegaNames = computed(() => new Map(this.bodegas().map(b => [b.id, `${b.codigo} · ${b.nombre}`])));
  private readonly locationNames = computed(() => {
    const names = new Map<number, string>();
    this.locationsByBodega().forEach(list => list.forEach(u => names.set(u.id, `${u.codigo} · ${u.nombre}`)));
    return names;
  });

  bodegaLabel(id: number | null | undefined): string {
    return id == null ? EMPTY_VALUE : this.bodegaNames().get(id) ?? `#${id}`;
  }

  locationLabel(id: number | null | undefined): string {
    return id == null ? EMPTY_VALUE : this.locationNames().get(id) ?? `#${id}`;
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
    const company = this.company;
    const missing = [...new Set(bodegaIds.filter((id): id is number => id != null))]
      .filter(id => force || !this.requestedLocations.has(id));
    missing.forEach(id => {
      this.requestedLocations.add(id);
      this.ubicacionService.listarPorBodega(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => {
          if (this.company !== company) return;
          this.locationsFailed.set(false);
          this.locationsByBodega.update(current => new Map(current).set(id, list));
        },
        error: () => {
          this.requestedLocations.delete(id);
          this.locationsFailed.set(true);
        },
      });
    });
  }

  private resetOnCompanyChange(): void {
    const company = this.session.companyId();
    if (company === this.company) return;
    this.company = company;
    this.requestedLocations.clear();
    this.bodegasRequested = false;
    this.bodegas.set([]);
    this.bodegasFailed.set(false);
    this.bodegasLoading.set(false);
    this.locationsFailed.set(false);
    this.locationsByBodega.set(new Map());
  }
}
