import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TableModule } from 'primeng/table';
import { COMPRAS_UI, LINEA_UI } from '@core/constants';
import { CalculoOrden } from '@core/models';
import { ProductoCacheService } from '@core/services';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';

const productIds = (lines: CalculoOrden['lineas']): number[] => lines.flatMap(l => l.productoId ?? []);

@Component({
  selector: 'app-orden-reparto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, TableModule, ProductoLabelComponent],
  template: `
    @let c = calculo();
    <p-table [value]="c.lineas" styleClass="p-datatable-sm" [scrollable]="true">
      <ng-template #header>
        <tr>
          <th>{{ ui.PRODUCT }}</th>
          <th class="num">{{ ui.NET }}</th>
          <th class="num">{{ ui.DISCOUNT }}</th>
          <th class="num">{{ ui.CHARGES }}</th>
          <th class="num">{{ ui.VAT }}</th>
          <th class="num">{{ ui.LANDED }}</th>
          <th class="num">{{ ui.UNIT_LANDED }}</th>
        </tr>
      </ng-template>
      <ng-template #body let-line>
        <tr>
          <td>
            @if (line.productoId != null) { <app-producto-label [id]="line.productoId" /> }
            @else { {{ line.descripcion || lineUi.NO_DESCRIPTION }} }
          </td>
          <td class="num">{{ line.neto | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
          <td class="num">{{ line.descuentoGlobal | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
          <td class="num">{{ line.cargos | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
          <td class="num">{{ line.iva | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
          <td class="num"><strong>{{ line.costoTotal | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></td>
          <td class="num">{{ line.costoUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
        </tr>
      </ng-template>
    </p-table>
    <dl class="totals">
      <div><dt>{{ ui.SUBTOTAL }}</dt><dd>{{ c.subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
      @if (c.descuentos) { <div><dt>{{ ui.DISCOUNTS }}</dt><dd>−{{ c.descuentos | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
      @if (c.cargosProveedor) { <div><dt>{{ ui.SUPPLIER_CHARGES }}</dt><dd>{{ c.cargosProveedor | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
      <div><dt>{{ ui.TOTAL }}</dt><dd>{{ c.total | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
      <div><dt>{{ ui.VAT }}</dt><dd>{{ c.iva | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
      <div><dt>{{ ui.TOTAL_WITH_VAT }}</dt><dd><strong>{{ c.totalConIva | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
      @if (c.cargosTerceros) { <div><dt>{{ ui.THIRD_PARTY }}</dt><dd>{{ c.cargosTerceros | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
      <div><dt>{{ ui.LANDED_TOTAL }}</dt><dd><strong>{{ c.costoTotal | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
    </dl>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .totals { display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; margin: 0.75rem 0 0; }
    .totals div { display: flex; gap: 1rem; }
    .totals dt { color: var(--p-text-muted-color); }
    .totals dd { margin: 0; min-width: 7rem; text-align: right; }
  `,
})
export class OrdenRepartoComponent {
  private readonly products = inject(ProductoCacheService);
  readonly calculo = input.required<CalculoOrden>();
  readonly ui = COMPRAS_UI.SPLIT;
  readonly lineUi = LINEA_UI;

  ngOnInit(): void { this.products.ensure(productIds(this.calculo().lineas)); }
  ngOnChanges(): void { this.products.ensure(productIds(this.calculo().lineas)); }
}
