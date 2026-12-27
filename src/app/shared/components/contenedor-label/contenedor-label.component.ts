// Uso: <app-contenedor-label [id]="line.contenedorId" /> (código del contenedor, su producto y su ubicación).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { REFERENCE_UI } from '@core/constants';
import { ContenedorCacheService, ContenedorRef, RefState } from '@core/services';
import { LocationLabelComponent } from '../location-label/location-label.component';
import { ProductoLabelComponent } from '../producto-label/producto-label.component';
import { RefTextComponent } from '../ref-text/ref-text.component';

@Component({
  selector: 'app-contenedor-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocationLabelComponent, ProductoLabelComponent, RefTextComponent],
  template: `
    <app-ref-text [state]="state()" [what]="ui.CONTAINER" [unavailable]="ui.CONTAINER_UNAVAILABLE" (retry)="retry()">
      @if (container(); as c) {
        <div class="container">
          <code>{{ c.codigoBarras }}</code>
          @if (c.sscc) { <small class="sscc">SSCC {{ c.sscc }}</small> }
          @if (c.productoId !== null) { <app-producto-label [id]="c.productoId" /> }
          @if (c.ubicacionId !== null) { <app-location-label [bodegaId]="c.bodegaId" [ubicacionId]="c.ubicacionId" /> }
        </div>
      }
    </app-ref-text>
  `,
  styles: `.container { display: flex; flex-direction: column; align-items: flex-start; gap: 0.25rem; }`,
})
export class ContenedorLabelComponent {
  private readonly cache = inject(ContenedorCacheService);

  readonly id = input.required<number>();

  protected readonly ui = REFERENCE_UI;
  protected readonly state = computed<RefState<ContenedorRef>>(() => this.cache.state(this.id()));
  protected readonly container = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.value : null;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.cache.ensure([id]));
    });
  }

  protected retry(): void {
    this.cache.retry(this.id());
  }
}
