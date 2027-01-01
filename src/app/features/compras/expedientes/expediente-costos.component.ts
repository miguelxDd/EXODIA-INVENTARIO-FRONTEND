import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TableModule } from 'primeng/table';
import { EXPEDIENTE_UI } from '@core/constants';
import { Expediente } from '@core/models';

@Component({
  selector: 'app-expediente-costos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, TableModule],
  template: `
    <h2>{{ c.TITLE }}</h2>
    <dl>
      @for (item of summary(); track item.label) {
        <div [class.total]="item.total"><dt>{{ item.label }}</dt><dd>{{ item.value | currency: 'USD' }}</dd></div>
      }
    </dl>
    @if (charges().length) {
      <p-table [value]="charges()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.ORDER }}</th><th>{{ c.CHARGE }}</th><th class="num">{{ c.CHARGE_ESTIMATED }}</th>
            <th class="num">{{ c.CHARGE_COVERED }}</th><th class="num">{{ c.CHARGE_BILLED }}</th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr><td>{{ row.order }}</td><td>{{ row.type }}</td><td class="num">{{ row.estimado | currency: 'USD' }}</td>
            <td class="num">{{ row.cubierto | currency: 'USD' }}</td><td class="num">{{ row.facturado | currency: 'USD' }}</td></tr>
        </ng-template>
      </p-table>
    }
  `,
  styles: `
    h2 { font-size: 1.15rem; margin-top: 0; }
    dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 0.75rem; margin: 0 0 1rem; }
    dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    dd { margin: 0; }
    .total dd { font-weight: 700; font-size: 1.1rem; }
    .num { text-align: right; white-space: nowrap; }
  `,
})
export class ExpedienteCostosComponent {
  readonly file = input.required<Expediente>();
  readonly ui = EXPEDIENTE_UI;
  readonly c = EXPEDIENTE_UI.COSTS;

  readonly summary = computed(() => {
    const costs = this.file().costos;
    const row = (label: string, value: number, total = false) => ({ label, value, total });
    return [
      row(this.c.GOODS, costs.valorMercancia), row(this.c.ESTIMATED, costs.cargosEstimados), row(this.c.BILLED, costs.cargosFacturados),
      row(this.c.COVERED, costs.estimadoCubierto), row(this.c.PENDING, costs.cargosPorFacturar),
      row(this.c.EXPENSES, costs.gastosExpediente), row(this.c.UNAPPROVED, costs.gastosSinAprobar),
      row(this.c.NON_CAPITAL, costs.gastosNoCapitalizables), row(this.c.VARIATION, costs.variacionCostoVenta),
      row(this.c.LANDED, costs.costoEnDestino, true),
    ];
  });

  readonly charges = computed(() => this.file().costos.cargos.map(charge => ({
    ...charge,
    order: this.file().ordenes.find(o => o.id === charge.ordenId)?.numero ?? '',
    type: (this.ui.EXPENSES.TYPES as Record<string, string>)[charge.tipo] ?? charge.tipo,
  })));
}
