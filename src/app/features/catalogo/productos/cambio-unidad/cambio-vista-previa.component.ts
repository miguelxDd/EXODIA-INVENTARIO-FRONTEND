import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { CATALOGO_UI, REFERENCE_UI } from '@core/constants';
import {
  ResumenCambioCompras, ResumenCambioInventario, ResumenCambioVentas, SimulacionCambioResponse, UnidadResponse,
} from '@core/models';
import { WarehouseCacheService } from '@core/services/warehouse-cache.service';
import { formatQuantity } from '@core/utils/format-quantity';
import { CambioBloqueosComponent } from './cambio-bloqueos.component';
import { equivalentPrice, shortUnit, summaryOf } from './cambio-unidad.utils';

const money = (value: number) => formatQuantity(value, 2, 6);

@Component({
  selector: 'app-cambio-vista-previa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MessageModule, SkeletonModule, TableModule, CambioBloqueosComponent],
  template: `
    @if (simulation().bloqueos.length) {
      <section class="surface-panel blocked" aria-labelledby="blockers-title">
        <h2 id="blockers-title">{{ ui.BLOCKERS_TITLE }}</h2>
        <p class="muted">{{ ui.BLOCKERS_HINT }}</p>
        <app-cambio-bloqueos [bloqueos]="simulation().bloqueos" />
      </section>
    }
    <p-message severity="warn" [text]="ui.PROMOTIONS_NOTE" />
    <p class="muted">{{ ui.NOT_TOUCHED }}</p>

    @if (inventory(); as inv) {
      <section class="surface-panel">
        <h2>{{ ui.CONTAINERS }}</h2>
        <dl class="figures">
          <div><dt>{{ ui.UNIT_COST(oldUnit()) }}</dt><dd>{{ costBefore() }}</dd></div>
          <div><dt>{{ ui.UNIT_COST(newUnit()) }}</dt><dd>{{ costAfter() }}</dd></div>
          <div>
            <dt>{{ ui.TOTAL_VALUE }}</dt>
            <dd>{{ totalBefore() }}
              @if (inv.valorTotalAntes === inv.valorTotalDespues) { <small class="muted">{{ ui.VALUE_UNCHANGED }}</small> }
              @else { <small class="error">{{ ui.VALUE_CHANGES(totalAfter()) }}</small> }
            </dd>
          </div>
        </dl>
        <p-table [value]="containers()" [scrollable]="true" styleClass="p-datatable-sm">
          <ng-template #header><tr><th>{{ ui.CONTAINER }}</th><th>{{ ui.BEFORE }}</th><th>{{ ui.AFTER }}</th></tr></ng-template>
          <ng-template #body let-row><tr><td><code>{{ row.code }}</code></td><td>{{ row.before }}</td><td>{{ row.after }}</td></tr></ng-template>
          <ng-template #emptymessage><tr><td colspan="3" class="empty-msg">{{ ui.NO_CONTAINERS }}</td></tr></ng-template>
        </p-table>
      </section>

      <section class="surface-panel">
        <h2>{{ ui.LIMITS }}</h2>
        @if (limits().length) {
          <p-table [value]="limits()" [scrollable]="true" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>{{ ui.WAREHOUSE }}</th><th>{{ ui.MINIMUM }}</th><th>{{ ui.MAXIMUM }}</th><th>{{ ui.REORDER }}</th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>@if (row.warehouse) { {{ row.warehouse }} } @else { <p-skeleton width="8rem" /> }</td>
                <td>{{ row.minimum }}</td><td>{{ row.maximum }}</td><td>{{ row.reorder }}</td>
              </tr>
            </ng-template>
          </p-table>
        } @else { <p class="muted">{{ ui.NO_LIMITS }}</p> }
      </section>
    }

    @if (purchases()) {
      <section class="surface-panel">
        <h2>{{ ui.ORDERS }}</h2>
        @if (orderLines().length) {
          <p-table [value]="orderLines()" [scrollable]="true" styleClass="p-datatable-sm">
            <ng-template #header>
              <tr><th>{{ ui.ORDER }}</th><th>{{ ui.ORDERED }}</th><th>{{ ui.IN_BASE }}</th><th>{{ ui.RECEIVED }}</th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td><a [routerLink]="['/compras', 'ordenes', row.orderId]">{{ row.number }}</a></td>
                <td>{{ row.ordered }}</td><td>{{ row.base }}</td><td>{{ row.received }}</td>
              </tr>
            </ng-template>
          </p-table>
        } @else { <p class="muted">{{ ui.NO_ORDERS }}</p> }
      </section>
    }

    @if (salesText()) {
      <section class="surface-panel"><h2>{{ ui.SALES }}</h2><p>{{ salesText() }}</p></section>
    }

    <section class="surface-panel">
      <h2>{{ ui.SUPPLIERS }}</h2>
      @if (suppliers().length) {
        <p-table [value]="suppliers()" [scrollable]="true" styleClass="p-datatable-sm">
          <ng-template #header><tr><th>{{ ui.SUPPLIER }}</th><th>{{ ui.SUPPLIER_COST }}</th></tr></ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.name }}</td>
              <td>{{ row.cost }} @if (row.equivalent) { <small class="muted">({{ row.equivalent }})</small> }</td>
            </tr>
          </ng-template>
        </p-table>
      } @else { <p class="muted">{{ ui.NO_SUPPLIERS }}</p> }
    </section>

    <section class="surface-panel">
      <h2>{{ ui.KITS }}</h2>
      @if (kits().length) {
        <p-table [value]="kits()" [scrollable]="true" styleClass="p-datatable-sm">
          <ng-template #header><tr><th>{{ ui.KIT }}</th><th>{{ ui.BEFORE }}</th><th>{{ ui.AFTER }}</th></tr></ng-template>
          <ng-template #body let-row><tr><td>{{ row.name }}</td><td>{{ row.before }}</td><td>{{ row.after }}</td></tr></ng-template>
        </p-table>
      } @else { <p class="muted">{{ ui.NO_KITS }}</p> }
    </section>

    <section class="surface-panel">
      <h2>{{ ui.PRESENTATIONS }}</h2>
      @if (previousPresentation()) { <p>{{ previousPresentation() }}</p> }
      @if (presentations().length) {
        <p-table [value]="presentations()" [scrollable]="true" styleClass="p-datatable-sm">
          <ng-template #header><tr><th>{{ ui.PRESENTATION }}</th><th>{{ ui.BEFORE }}</th><th>{{ ui.AFTER }}</th></tr></ng-template>
          <ng-template #body let-row><tr><td>{{ row.name }}</td><td>{{ row.before }}</td><td>{{ row.after }}</td></tr></ng-template>
        </p-table>
      } @else if (!previousPresentation()) { <p class="muted">{{ ui.NO_PRESENTATIONS }}</p> }
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
    h2 { font-size: 1.05rem; margin: 0 0 0.75rem; }
    p { margin: 0; }
    .blocked { border-color: var(--p-red-500); }
    .figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.75rem; margin: 0 0 0.75rem; }
    dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    dd { margin: 0; font-weight: 600; }
    dd small { display: block; font-weight: 400; }
    .muted { color: var(--p-text-muted-color); }
    .error { color: var(--p-red-500); }
  `,
})
export class CambioVistaPreviaComponent {
  private readonly warehouses = inject(WarehouseCacheService);

  readonly simulation = input.required<SimulacionCambioResponse>();
  readonly units = input.required<readonly UnidadResponse[]>();
  readonly ui = CATALOGO_UI.UNIT_CHANGE;

  private readonly unitById = computed(() => new Map(this.units().map(u => [u.id, shortUnit(u)])));
  readonly oldUnit = computed(() => this.unitName(this.simulation().unidadAnteriorId, this.simulation().unidadAnterior));
  readonly newUnit = computed(() => this.unitName(this.simulation().unidadNuevaId, this.simulation().unidadNueva));

  readonly inventory = computed(() => summaryOf<ResumenCambioInventario>(this.simulation().participantes, 'inventario'));
  readonly purchases = computed(() => summaryOf<ResumenCambioCompras>(this.simulation().participantes, 'compras'));
  readonly salesText = computed(() => {
    const sales = summaryOf<ResumenCambioVentas>(this.simulation().participantes, 'ventas');
    return sales && this.ui.SALES_SUMMARY(sales.borradores, sales.preciosConservados, sales.promocionesConvertidas);
  });

  readonly costBefore = computed(() => money(this.inventory()?.costoUnitarioAntes ?? 0));
  readonly costAfter = computed(() => money(this.inventory()?.costoUnitarioDespues ?? 0));
  readonly totalBefore = computed(() => money(this.inventory()?.valorTotalAntes ?? 0));
  readonly totalAfter = computed(() => money(this.inventory()?.valorTotalDespues ?? 0));

  readonly containers = computed(() => (this.inventory()?.contenedores ?? []).map(c => ({
    code: c.codigoBarras,
    before: this.quantity(c.cantidadAntes, this.oldUnit()),
    after: this.quantity(c.cantidadDespues, this.newUnit()),
  })));

  readonly limits = computed(() => (this.inventory()?.maximosMinimos ?? []).map(l => {
    const warehouse = this.warehouses.bodegaById().get(l.bodegaId);
    const missing = this.warehouses.bodegasLoading() ? null : REFERENCE_UI.BODEGA_UNAVAILABLE;
    return {
      warehouse: warehouse ? `${warehouse.codigo} · ${warehouse.nombre}` : missing,
      minimum: this.range(l.minimoAntes, l.minimoDespues),
      maximum: this.range(l.maximoAntes, l.maximoDespues),
      reorder: this.range(l.reordenAntes, l.reordenDespues),
    };
  }));

  readonly orderLines = computed(() => (this.purchases()?.ordenes ?? []).flatMap(order => order.lineas.map(line => ({
    orderId: order.ordenId,
    number: order.numero,
    ordered: this.quantity(line.cantidad, line.unidadNombre),
    base: this.ui.ARROW(this.quantity(line.cantidadBaseAnterior, this.oldUnit()), this.quantity(line.cantidadBaseNueva, this.newUnit())),
    received: this.ui.ARROW(this.quantity(line.recibidaBaseAnterior, this.oldUnit()), this.quantity(line.recibidaBaseNueva, this.newUnit())),
  }))));

  readonly suppliers = computed(() => this.simulation().proveedores.map(s => {
    const unit = this.unitName(s.unidadCompraId, REFERENCE_UI.UNIT_UNAVAILABLE);
    const perOldUnit = s.unidadCompraId === this.simulation().unidadAnteriorId;
    return {
      name: s.nombre,
      cost: s.costo == null ? '—' : this.ui.PER(money(s.costo), unit),
      equivalent: s.costo != null && perOldUnit
        ? this.ui.SUPPLIER_EQUIVALENT(money(equivalentPrice(s.costo, this.simulation().factor)), this.newUnit()) : null,
    };
  }));

  readonly kits = computed(() => this.simulation().kits.map(k => ({
    name: `${k.sku} · ${k.nombre}`,
    before: this.quantity(k.cantidadActual, this.oldUnit()),
    after: k.cantidadNueva == null ? this.ui.KIT_MANUAL : this.quantity(k.cantidadNueva, this.newUnit()),
  })));

  readonly presentations = computed(() => this.simulation().presentaciones.map(p => ({
    name: p.nombre,
    before: this.quantity(p.factorActual, this.oldUnit()),
    after: this.quantity(p.factorNuevo, this.newUnit()),
  })));

  readonly previousPresentation = computed(() => {
    const previous = this.simulation().presentacionAnterior;
    return previous ? this.ui.PREVIOUS_PRESENTATION(previous.nombre, formatQuantity(previous.factor), this.newUnit()) : null;
  });

  constructor() {
    effect(() => {
      if (this.inventory()?.maximosMinimos.length) untracked(() => this.warehouses.loadBodegas());
    });
  }

  private unitName(id: number, fallback: string): string {
    return this.unitById().get(id) ?? fallback;
  }

  private quantity(value: number, unit: string): string {
    return `${formatQuantity(value)} ${unit}`;
  }

  private range(before: number | null, after: number | null): string {
    return before == null || after == null ? '—'
      : this.ui.ARROW(this.quantity(before, this.oldUnit()), this.quantity(after, this.newUnit()));
  }
}
