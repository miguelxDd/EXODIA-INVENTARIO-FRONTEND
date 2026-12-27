// Uso: <app-location-label [bodegaId]="row.bodegaId" [ubicacionId]="row.ubicacionId" /> (sin ubicación muestra solo la bodega).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { ScopeType } from '@core/models';
import { RefState, WarehouseCacheService } from '@core/services';
import { PathSegment, bodegaSegment } from '@core/utils/location-path';
import { LocationPathComponent } from '../location-path/location-path.component';
import { RefTextComponent } from '../ref-text/ref-text.component';

interface ResolvedPath {
  readonly segments: readonly PathSegment[];
  readonly code: string | null;
}

@Component({
  selector: 'app-location-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocationPathComponent, RefTextComponent],
  template: `
    @if (bodegaId() == null) {
      {{ empty }}
    } @else {
      <app-ref-text [state]="state()" [what]="ui.LOCATION" [unavailable]="ui.LOCATION_UNAVAILABLE" (retry)="retry()">
        @if (resolved(); as path) { <app-location-path [segments]="shown()" [code]="path.code" /> }
      </app-ref-text>
    }
  `,
})
export class LocationLabelComponent {
  private readonly warehouses = inject(WarehouseCacheService);

  readonly bodegaId = input.required<number | null | undefined>();
  readonly ubicacionId = input<number | null | undefined>(null);

  // Hides the levels down to this one when the screen already shows them.
  readonly after = input<{ readonly tipo: ScopeType; readonly id: number } | null>(null);

  protected readonly ui = REFERENCE_UI;
  protected readonly empty = INVENTARIO_UI.COMMON.EMPTY_VALUE;
  protected readonly state = computed<RefState<ResolvedPath>>(() => {
    const bodegaId = this.bodegaId()!;
    const ubicacionId = this.ubicacionId();
    if (ubicacionId == null) {
      const bodega = this.warehouses.bodegaById().get(bodegaId);
      if (bodega) return { status: 'ready', value: { segments: [bodegaSegment(bodega)], code: null } };
      if (this.warehouses.bodegasFailed()) return { status: 'failed' };
      return { status: this.warehouses.bodegasLoading() ? 'loading' : 'unavailable' };
    }
    const segments = this.warehouses.locationPathOf(ubicacionId, bodegaId);
    if (segments) {
      const location = this.warehouses.locationsOf(bodegaId).find(u => u.id === ubicacionId);
      return { status: 'ready', value: { segments, code: location?.codigo ?? null } };
    }
    if (this.warehouses.failedBodegas().has(bodegaId)) return { status: 'failed' };
    return { status: this.warehouses.locationsByBodega().has(bodegaId) ? 'unavailable' : 'loading' };
  });
  protected readonly resolved = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.value : null;
  });

  protected readonly shown = computed(() => {
    const segments = this.resolved()?.segments ?? [];
    const after = this.after();
    const from = after ? segments.findIndex(s => s.type === after.tipo && s.id === after.id) : -1;
    return from >= 0 && from < segments.length - 1 ? segments.slice(from + 1) : segments;
  });

  constructor() {
    effect(() => {
      const bodegaId = this.bodegaId();
      const ubicacionId = this.ubicacionId();
      if (bodegaId == null) return;
      untracked(() => {
        this.warehouses.loadBodegas();
        if (ubicacionId != null) this.warehouses.ensureLocations([bodegaId]);
      });
    });
  }

  protected retry(): void {
    this.warehouses.loadBodegas(true);
    if (this.ubicacionId() != null) this.warehouses.ensureLocations([this.bodegaId()], true);
  }
}
