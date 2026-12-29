// Uso: <app-bodega-label [id]="row.bodegaId" /> (muestra «código · nombre»).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { BodegaResponse } from '@core/models';
import { RefState, SessionService, WarehouseCacheService } from '@core/services';
import { RefTextComponent } from '../ref-text/ref-text.component';

@Component({
  selector: 'app-bodega-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RefTextComponent],
  template: `
    @if (id() == null) {
      {{ empty }}
    } @else {
      <app-ref-text [state]="state()" [what]="ui.BODEGA" [unavailable]="ui.BODEGA_UNAVAILABLE" (retry)="retry()">{{ text() }}</app-ref-text>
    }
  `,
})
export class BodegaLabelComponent {
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly session = inject(SessionService);

  readonly id = input.required<number | null | undefined>();

  protected readonly ui = REFERENCE_UI;
  protected readonly empty = INVENTARIO_UI.COMMON.EMPTY_VALUE;
  protected readonly state = computed<RefState<BodegaResponse>>(() => {
    if (!this.session.can('inventario.bodega.consultar')) return { status: 'unavailable' };
    const bodega = this.warehouses.bodegaById().get(this.id()!);
    if (bodega) return { status: 'ready', value: bodega };
    if (this.warehouses.bodegasFailed()) return { status: 'failed' };
    return { status: this.warehouses.bodegasLoading() ? 'loading' : 'unavailable' };
  });
  protected readonly text = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? `${state.value.codigo} · ${state.value.nombre}` : '';
  });

  constructor() {
    effect(() => {
      if (this.id() != null) untracked(() => this.session.can('inventario.bodega.consultar') && this.warehouses.loadBodegas());
    });
  }

  protected retry(): void {
    this.warehouses.loadBodegas(true);
  }
}
