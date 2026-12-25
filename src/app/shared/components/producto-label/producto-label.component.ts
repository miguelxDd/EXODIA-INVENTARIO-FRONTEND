// Uso: <app-producto-label [id]="row.productoId" /> (muestra «SKU · nombre»; sin módulo de catálogo o sin resolver, muestra #id).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { INVENTARIO_UI } from '@core/constants';
import { ProductoCacheService } from '@core/services';

@Component({
  selector: 'app-producto-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [attr.title]="hint()">{{ text() }}</span>`,
})
export class ProductoLabelComponent {
  private readonly cache = inject(ProductoCacheService);

  readonly id = input.required<number | null | undefined>();

  protected readonly text = computed(() => {
    const id = this.id();
    if (id == null) return INVENTARIO_UI.COMMON.EMPTY_VALUE;
    const entry = this.cache.entries().get(id);
    return entry ? `${entry.sku} · ${entry.nombre}` : `#${id}`;
  });

  protected readonly hint = computed(() => {
    const id = this.id();
    if (id == null || !this.cache.available) return null;
    const entry = this.cache.entries().get(id);
    if (entry === undefined) return INVENTARIO_UI.PRODUCT_LABEL.LOADING;
    return entry === null ? INVENTARIO_UI.PRODUCT_LABEL.NOT_FOUND : null;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      if (id != null) this.cache.ensure([id]);
    });
  }
}
