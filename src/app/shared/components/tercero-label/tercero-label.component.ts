// Uso: <app-tercero-label [id]="row.clienteId" /> (muestra «documento · nombre»).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { RefState, TerceroCacheService, TerceroRef } from '@core/services';
import { RefTextComponent } from '../ref-text/ref-text.component';

@Component({
  selector: 'app-tercero-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RefTextComponent],
  template: `
    @if (id() == null) {
      {{ empty }}
    } @else {
      <app-ref-text [state]="state()" [what]="ui.PARTY" [unavailable]="ui.PARTY_UNAVAILABLE" (retry)="retry()">{{ text() }}</app-ref-text>
    }
  `,
})
export class TerceroLabelComponent {
  private readonly cache = inject(TerceroCacheService);

  readonly id = input.required<number | null | undefined>();

  protected readonly ui = REFERENCE_UI;
  protected readonly empty = INVENTARIO_UI.COMMON.EMPTY_VALUE;
  protected readonly state = computed<RefState<TerceroRef>>(() => this.cache.state(this.id()!));
  protected readonly text = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? `${state.value.documento} · ${state.value.nombre}` : '';
  });

  constructor() {
    effect(() => {
      const id = this.id();
      if (id != null) untracked(() => this.cache.ensure([id]));
    });
  }

  protected retry(): void {
    this.cache.retry(this.id()!);
  }
}
