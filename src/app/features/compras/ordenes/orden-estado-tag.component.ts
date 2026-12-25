import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { ORDEN_ESTADO_LABELS, ORDEN_ESTADO_SEVERITY } from '@core/constants';
import { EstadoOrdenCompra } from '@core/models';

@Component({
  selector: 'app-orden-estado-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TagModule],
  template: `<p-tag [value]="label()" [severity]="severity()" />`,
})
export class OrdenEstadoTagComponent {
  readonly estado = input.required<EstadoOrdenCompra>();
  readonly label = computed(() => ORDEN_ESTADO_LABELS[this.estado()]);
  readonly severity = computed(() => ORDEN_ESTADO_SEVERITY[this.estado()]);
}
