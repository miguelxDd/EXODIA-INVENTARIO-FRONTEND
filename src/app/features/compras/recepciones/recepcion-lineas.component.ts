import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TableModule } from 'primeng/table';
import { COMPRAS_UI, RECEPCIONES_UI } from '@core/constants';
import { RecepcionDetalle } from '@core/models';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';

@Component({
  selector: 'app-recepcion-lineas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, TableModule, ProductoLabelComponent],
  template: `
    <p-table [value]="lines()" styleClass="p-datatable-sm" [scrollable]="true">
      <ng-template #header>
        <tr><th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.QUANTITY }}</th><th class="num">{{ ui.COST }}</th></tr>
      </ng-template>
      <ng-template #body let-line>
        <tr>
          <td><app-producto-label [id]="line.productoId" /></td>
          <td class="num">{{ line.cantidad | number: '1.0-6' }}</td>
          <td class="num">{{ (line.costoImporte | currency: 'USD' : 'symbol' : '1.2-2') ?? noValue }}</td>
        </tr>
      </ng-template>
    </p-table>
  `,
  styles: `.num { text-align: right; white-space: nowrap; }`,
})
export class RecepcionLineasComponent {
  readonly lines = input.required<RecepcionDetalle['lineas']>();
  readonly ui = RECEPCIONES_UI;
  readonly noValue = COMPRAS_UI.COMMON.NO_VALUE;
}
