import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TagModule } from 'primeng/tag';
import {
  FILA_ESTADO_LABELS, FILA_ESTADO_SEVERITY, IMPORTACION_ESTADO_LABELS, IMPORTACION_ESTADO_SEVERITY,
} from '@core/constants';
import type { EstadoFila, EstadoImportacion } from '@core/models';

@Component({
  selector: 'app-importacion-estado-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TagModule],
  template: `<p-tag [value]="label()" [severity]="severity()" />`,
})
export class ImportacionEstadoTagComponent {
  readonly estado = input.required<EstadoImportacion | EstadoFila>();
  readonly row = input(false);
  readonly label = computed(() => this.row()
    ? FILA_ESTADO_LABELS[this.estado() as EstadoFila]
    : IMPORTACION_ESTADO_LABELS[this.estado() as EstadoImportacion]);
  readonly severity = computed(() => this.row()
    ? FILA_ESTADO_SEVERITY[this.estado() as EstadoFila]
    : IMPORTACION_ESTADO_SEVERITY[this.estado() as EstadoImportacion]);
}
