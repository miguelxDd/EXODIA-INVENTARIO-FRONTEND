// Uso: <app-location-label [bodegaId]="row.bodegaId" [ubicacionId]="row.ubicacionId" /> (sin ubicación muestra solo la bodega).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { ScopeSegment, ScopeType } from '@core/models';
import { RefState, WarehouseCacheService } from '@core/services';
import { PathSegment, bodegaSegment } from '@core/utils/location-path';
import { LocationPathComponent } from '../location-path/location-path.component';
import { RefTextComponent } from '../ref-text/ref-text.component';

interface ResolvedPath {
  readonly segments: readonly PathSegment[];
  readonly code: string | null;
  readonly inactive?: boolean;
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
        @if (resolved(); as path) {
          @if (path.segments.length) {
            <app-location-path [segments]="shown()" [code]="path.code" [compact]="compact()" />
            @if (path.inactive) { <small class="inactive">{{ ui.INACTIVE_MARK }}</small> }
          } @else {
            <code>{{ path.code }}</code>
          }
        }
      </app-ref-text>
    }
  `,
  styles: `.inactive { color: var(--p-text-muted-color); }`,
})
export class LocationLabelComponent {
  private readonly warehouses = inject(WarehouseCacheService);

  readonly bodegaId = input.required<number | null | undefined>();
  readonly ubicacionId = input<number | null | undefined>(null);
  // Code sent by the API along with the id; names a location that is no longer active.
  readonly code = input<string | null | undefined>(null);
  readonly compact = input(false);
  // Named route sent by the API, also for locations that are no longer active.
  readonly route = input<readonly ScopeSegment[] | null | undefined>(null);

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
    const location = this.warehouses.locationOf(ubicacionId);
    const inactive = location?.activo === false;
    const route = this.route();
    if (route?.length) {
      const segments = route.map(s => ({ type: s.tipo, id: s.id, code: s.codigo, name: s.nombre }));
      return { status: 'ready', value: { segments, code: this.routeCode(), inactive } };
    }
    if (location) {
      return { status: 'ready', value: { segments: this.warehouses.pathOfLocation(location), code: location.codigo, inactive } };
    }
    const state = this.warehouses.locationState(ubicacionId);
    // The code the API sent still names a location that cannot be read.
    const code = this.code();
    if (state.status === 'unavailable' && code) return { status: 'ready', value: { segments: [], code } };
    return { status: state.status === 'ready' ? 'loading' : state.status };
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

  private routeCode(): string | null {
    return this.route()?.find(s => s.tipo === 'UBICACION')?.codigo ?? null;
  }

  constructor() {
    effect(() => {
      const bodegaId = this.bodegaId();
      const ubicacionId = this.ubicacionId();
      if (bodegaId == null) return;
      untracked(() => {
        this.warehouses.loadBodegas();
        this.warehouses.ensureLocations([{ bodegaId, ubicacionId }]);
      });
    });
  }

  protected retry(): void {
    this.warehouses.loadBodegas(true);
    const ubicacionId = this.ubicacionId();
    if (ubicacionId != null) this.warehouses.retryLocation(ubicacionId, this.bodegaId()!);
  }
}
