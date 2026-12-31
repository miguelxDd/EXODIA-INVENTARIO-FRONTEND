import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { COBRAR_UI } from '@core/constants';
import { CuentaPorCobrarService } from '@core/services';
import { resourceError } from '@core/utils/money-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';

@Component({
  selector: 'app-documento-cobrar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, ProgressSpinnerModule, TableModule, TagModule, LoadErrorComponent, RequiereDirective, IsoDayPipe,
    UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.DETAIL_TITLE(doc()?.referencia ?? '') }}
          @if (doc(); as d) { <p-tag [value]="ui.STATES[d.estado]" [severity]="ui.SEVERITY[d.estado]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/cuentas-por-cobrar" />
    </div>
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (doc(); as d) {
      <div class="actions surface-panel">
        @if (d.saldo > 0) {
          <p-button *appRequiere="'finanzas.cobro.registrar'" [label]="ui.COLLECT" icon="pi pi-money-bill"
            routerLink="/finanzas/cobros/nuevo" [queryParams]="{ clienteId: d.clienteId, documentoId: d.id }" />
        }
        <p-button [label]="ui.STATEMENT" icon="pi pi-list" severity="secondary" [outlined]="true"
          [routerLink]="['/finanzas/clientes', d.clienteId]" />
      </div>
      <dl class="facts surface-panel">
        <div><dt>{{ ui.CLIENT }}</dt><dd>{{ d.clienteCodigo }} · {{ d.clienteNombre }}</dd></div>
        <div><dt>{{ ui.DOCUMENT }}</dt><dd>{{ d.numeroDocumento }}</dd></div>
        @if (d.ventaNumero) { <div><dt>{{ ui.SALE }}</dt><dd>{{ d.ventaNumero }}</dd></div> }
        @if (d.sucursalNombre) { <div><dt>{{ ui.BRANCH }}</dt><dd>{{ d.sucursalNombre }}</dd></div> }
        <div><dt>{{ ui.CONDITION }}</dt><dd>{{ ui.CONDITIONS[d.condicion] }}</dd></div>
        <div><dt>{{ ui.CREDIT_DAYS }}</dt><dd>{{ d.diasCredito }}</dd></div>
        <div><dt>{{ ui.ISSUED }}</dt><dd>{{ d.fechaEmision | isoDay }}</dd></div>
        <div><dt>{{ ui.DUE }}</dt><dd>{{ d.vencimiento | isoDay }}</dd></div>
        <div><dt>{{ ui.TOTAL }}</dt><dd>{{ d.total | usd }}</dd></div>
        <div><dt>{{ ui.VAT }}</dt><dd>{{ d.iva | usd }}</dd></div>
        <div><dt>{{ ui.APPLIED }}</dt><dd>{{ d.aplicado | usd }}</dd></div>
        <div><dt>{{ ui.BALANCE }}</dt><dd><strong>{{ d.saldo | usd }}</strong></dd></div>
        @if (d.motivoAnulacion) { <div><dt>{{ ui.CANCEL_REASON }}</dt><dd>{{ d.motivoAnulacion }}</dd></div> }
      </dl>
      <section class="surface-panel" aria-labelledby="cxc-cuotas">
        <h2 id="cxc-cuotas">{{ ui.INSTALLMENTS }}</h2>
        <p-table [value]="d.cuotas" styleClass="p-datatable-sm">
          <ng-template #header><tr><th>{{ ui.DUE }}</th><th class="num">{{ ui.AMOUNT }}</th></tr></ng-template>
          <ng-template #body let-row><tr><td>{{ row.vencimiento | isoDay }}</td><td class="num">{{ row.importe | usd }}</td></tr></ng-template>
        </p-table>
      </section>
      <section class="surface-panel" aria-labelledby="cxc-aplicaciones">
        <h2 id="cxc-aplicaciones">{{ ui.APPLICATIONS }}</h2>
        <p-table [value]="d.aplicaciones" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.APPLICATION }}</th><th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>
                @if (row.tipo === 'COBRO') { <a [routerLink]="['/finanzas/cobros', row.id]">{{ row.numero }}</a> }
                @else { {{ ui.KINDS[row.tipo] || row.tipo }} {{ row.numero }} }
              </td>
              <td class="num">{{ row.importe | usd }}</td>
              <td>{{ row.revertida ? ui.REVERSED : ui.ACTIVE }}</td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="3" class="empty">{{ ui.NO_APPLICATIONS }}</td></tr></ng-template>
        </p-table>
      </section>
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class DocumentoCobrarPageComponent {
  private readonly api = inject(CuentaPorCobrarService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = COBRAR_UI;
  readonly resource = rxResource({ stream: () => this.api.documento(this.id) });
  readonly doc = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
}
