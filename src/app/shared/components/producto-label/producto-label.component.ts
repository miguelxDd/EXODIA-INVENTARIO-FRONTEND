// Uso: <app-producto-label [id]="row.productoId" /> (muestra «SKU · nombre»).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { ProductoCacheService, ProductoRef, RefState } from '@core/services';
import { RefTextComponent } from '../ref-text/ref-text.component';

@Component({
  selector: 'app-producto-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RefTextComponent],
  template: `
    @if (id() == null) {
      {{ empty }}
    } @else {
      <app-ref-text [state]="state()" [what]="ui.PRODUCT" [unavailable]="ui.PRODUCT_UNAVAILABLE" (retry)="retry()">{{ text() }}</app-ref-text>
    }
  `,
})
export class ProductoLabelComponent {
  private readonly cache = inject(ProductoCacheService);

  readonly id = input.required<number | null | undefined>();

  protected readonly ui = REFERENCE_UI;
  protected readonly empty = INVENTARIO_UI.COMMON.EMPTY_VALUE;
  protected readonly state = computed<RefState<ProductoRef>>(() => this.cache.state(this.id()!));
  protected readonly text = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? `${state.value.sku} · ${state.value.nombre}` : '';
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
