// Uso: <app-producto-imagen [image]="producto.imagen" variant="miniatura" [size]="40" [alt]="sku + ' · ' + nombre" />
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { API, CATALOGO_UI } from '@core/constants';
import { ProductoImagen, VarianteImagen } from '@core/models';

@Component({
  selector: 'app-producto-imagen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  template: `
    @if (source(); as url) {
      <img [src]="url" [alt]="alt()" [width]="size()" [height]="size()" loading="lazy" decoding="async"
        (error)="failed.set(url)" />
    } @else {
      <span class="placeholder" role="img" [attr.aria-label]="missingAlt()">
        <i class="pi pi-image" aria-hidden="true" [style.font-size.px]="size() * 0.42"></i>
      </span>
    }
  `,
  styles: `
    :host { display: inline-block; flex: none; overflow: hidden; border-radius: 6px; vertical-align: middle;
      border: 1px solid var(--p-content-border-color); background: var(--p-content-background); box-sizing: content-box; }
    img { display: block; width: 100%; height: 100%; object-fit: contain; }
    .placeholder { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center;
      color: var(--p-text-muted-color); background: var(--p-content-hover-background); }
  `,
})
export class ProductoImagenComponent {
  readonly image = input<ProductoImagen | null | undefined>(null);
  readonly variant = input<VarianteImagen>('miniatura');
  readonly size = input(40);
  readonly alt = input.required<string>();

  readonly failed = signal<string | null>(null);
  readonly missingAlt = computed(() => CATALOGO_UI.IMAGE.NONE_ALT(this.alt()));
  readonly source = computed(() => {
    const path = this.image()?.[this.variant()];
    const url = path ? `${API.BASE_URL}${path}` : null;
    return url === this.failed() ? null : url;
  });
}
