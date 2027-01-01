import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { LOTES_UI } from '@core/constants';
import { EstadoLote } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { resourceError } from '@core/utils/money-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { secondSignatureText } from '@core/utils/second-signature';

@Component({
  selector: 'app-lotes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, TableModule, TagModule, LoadErrorComponent, RequiereDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ subtitle() }}</p>
      </div>
      <p-button *appRequiere="'finanzas.lote.preparar'" [label]="ui.NEW" icon="pi pi-plus" routerLink="/finanzas/lotes-pago/nuevo" />
    </div>
    <div class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.DESCRIPTION }}</th><th>{{ ui.PLANNED }}</th><th class="num">{{ ui.TOTAL }}</th>
              <th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/lotes-pago', row.id]">{{ row.numero }}</a></td>
              <td class="wrap">{{ row.descripcion }}</td>
              <td>{{ row.fechaPrevista | isoDay }}</td>
              <td class="num">{{ row.total | usd }}</td>
              <td><p-tag [value]="ui.STATES[state(row.estado)]" [severity]="ui.SEVERITY[state(row.estado)]" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
  `,
})
export class LotesPageComponent {
  private readonly api = inject(CuentaPorPagarService);

  readonly ui = LOTES_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly size = 20;
  readonly first = signal(0);
  readonly resource = rxResource({
    params: () => this.first() / this.size,
    stream: ({ params }) => this.api.lotes(params, this.size),
  });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));

  state(value: unknown): EstadoLote { return value as EstadoLote; }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }
}
