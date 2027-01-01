import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { RECEPCIONES_UI } from '@core/constants';
import { BodegaDestino, RecepcionDetalle } from '@core/models';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';

@Component({
  selector: 'app-recepcion-bodega',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TagModule, BodegaLabelComponent],
  template: `
    @let r = receipt();
    <div class="where">
      @if (r.bodega) {
        @if (r.bodega.codigo) { <span>{{ text(r.bodega) }}</span> } @else { <app-bodega-label [id]="r.bodega.id" /> }
      } @else {
        <span class="muted">{{ ui.UNKNOWN_WAREHOUSE }}</span>
      }
      @if (r.otraBodega) { <p-tag [value]="ui.OTHER_WAREHOUSE" severity="warn" /> }
      @if (r.pendienteRegularizacion) { <p-tag [value]="ui.TO_REGULARIZE" severity="danger" /> }
    </div>
    @if (r.otraBodega && r.bodegaDestino) {
      <small class="muted">{{ ui.EXPECTED }}
        @if (r.bodegaDestino.codigo) { {{ text(r.bodegaDestino) }} } @else { <app-bodega-label [id]="r.bodegaDestino.id" /> }
      </small>
    }
  `,
  styles: `
    .where { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    small { display: block; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class RecepcionBodegaComponent {
  readonly receipt = input.required<RecepcionDetalle>();
  readonly ui = RECEPCIONES_UI;

  text(bodega: BodegaDestino): string {
    return `${bodega.codigo} · ${bodega.nombre}`;
  }
}
