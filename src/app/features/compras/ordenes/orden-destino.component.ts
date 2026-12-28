import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { COMPRAS_UI } from '@core/constants';
import { BodegaDestino } from '@core/models';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';

@Component({
  selector: 'app-orden-destino',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BodegaLabelComponent],
  template: `
    @if (text(); as name) {
      {{ name }}
    } @else if (id() != null) {
      <app-bodega-label [id]="id()" />
    } @else {
      {{ none }}
    }
  `,
})
export class OrdenDestinoComponent {
  readonly id = input.required<number | null>();
  readonly warehouse = input<BodegaDestino | null | undefined>(null);

  protected readonly none = COMPRAS_UI.COMMON.NO_DESTINATION;
  protected readonly text = computed(() => {
    const warehouse = this.warehouse();
    return warehouse?.nombre ? `${warehouse.codigo} · ${warehouse.nombre}` : null;
  });
}
