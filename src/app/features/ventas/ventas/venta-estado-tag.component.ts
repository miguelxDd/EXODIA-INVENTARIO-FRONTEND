import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { VENTA_ESTADO_LABELS, VENTA_ESTADO_SEVERITY } from '@core/constants';
import { EstadoVenta } from '@core/models';

@Component({
  selector: 'app-venta-estado-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TagModule],
  template: `<p-tag [value]="label()" [severity]="severity()" />`,
})
export class VentaEstadoTagComponent {
  readonly estado = input.required<EstadoVenta>();
  readonly label = computed(() => VENTA_ESTADO_LABELS[this.estado()]);
  readonly severity = computed(() => VENTA_ESTADO_SEVERITY[this.estado()]);
}
