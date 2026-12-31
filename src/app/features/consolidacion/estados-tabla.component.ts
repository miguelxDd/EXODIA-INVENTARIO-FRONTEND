import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TableModule } from 'primeng/table';
import { CLASE_CONSOLIDADA, CONSOLIDACION_UI, TOTALES_CONSOLIDADOS } from '@core/constants/consolidacion.constants';
import { ClaseConsolidada, Consolidado } from '@core/models/consolidacion.model';

@Component({
  selector: 'app-estados-tabla',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, TableModule],
  template: `
    <h3>{{ ui.TOTALS }}</h3>
    <dl class="totals">
      @for (total of totals; track total.key) {
        <div><dt>{{ total.label }}</dt><dd>{{ data().totales[total.key] | currency: 'USD' }}</dd></div>
      }
    </dl>
    <p-table [value]="data().lineas" styleClass="p-datatable-sm" [scrollable]="true">
      <ng-template #header>
        <tr><th>{{ ui.ACCOUNT }}</th><th>{{ ui.CLASS }}</th>
          @for (m of data().miembros; track m.empresaId) { <th class="num">{{ m.nombre }}</th> }
          <th class="num">{{ ui.AGGREGATE }}</th><th class="num">{{ ui.ELIMINATIONS }}</th><th class="num">{{ ui.CONSOLIDATED }}</th>
        </tr>
      </ng-template>
      <ng-template #body let-line>
        <tr><td>{{ line.cuenta }} · {{ line.nombre }}</td><td>{{ classLabel(line.clase) }}</td>
          @for (m of data().miembros; track m.empresaId) {
            <td class="num">{{ (line.porEmpresa[m.empresaId] ?? 0) | currency: 'USD' }}</td>
          }
          <td class="num">{{ line.agregado | currency: 'USD' }}</td><td class="num">{{ line.eliminaciones | currency: 'USD' }}</td>
          <td class="num"><strong>{{ line.consolidado | currency: 'USD' }}</strong></td></tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td [attr.colspan]="5 + data().miembros.length" class="empty-msg">{{ ui.EMPTY }}</td></tr>
      </ng-template>
    </p-table>
  `,
  styles: `
    .totals { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: var(--space-sm); }
    .totals dd { margin: 0; font-weight: 600; }
    .num { text-align: right; white-space: nowrap; }
  `,
})
export class EstadosTablaComponent {
  readonly data = input.required<Consolidado>();

  readonly ui = CONSOLIDACION_UI.VIEW;
  readonly totals = TOTALES_CONSOLIDADOS;

  classLabel(value: string): string {
    return CLASE_CONSOLIDADA[value as ClaseConsolidada] ?? value;
  }
}
