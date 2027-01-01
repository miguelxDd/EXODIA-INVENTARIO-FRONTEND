import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { COSTOS_UI, COSTO_ESTADO, COSTO_SEVERITY, TIPO_COSTO } from '@core/constants/costos.constants';
import { CostoDestino } from '@core/models/costos.model';
import { CostoService } from '@core/services/costo.service';
import { gestionError } from '@core/utils/gestion-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { secondSignatureText } from '@core/utils/second-signature';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

const SIZE = 20;

@Component({
  selector: 'app-destino-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IsoDatePipe, CurrencyPipe, RouterLink, ButtonModule, TableModule, TagModule, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ subtitle() }}</p></div>
      <div class="actions">
        <p-button [label]="ui.PRORATION.LINK" icon="pi pi-percentage" severity="secondary" [outlined]="true"
          routerLink="/costos/destino/prorrateo" />
        <p-button *appRequiere="'costos.destino.registrar'" [label]="ui.NEW" icon="pi pi-plus" routerLink="/costos/destino/nuevo" />
      </div>
    </div>
    @if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <div class="surface-panel">
      <p-table [value]="rows()" [loading]="loading()" styleClass="p-datatable-sm" [scrollable]="true" [lazy]="true"
        (onLazyLoad)="go($event.first ?? 0)" [paginator]="total() > size" [rows]="size" [first]="page() * size"
        [totalRecords]="total()">
        <ng-template #header>
          <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.SUPPLIER }}</th>
            <th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><a [routerLink]="['/costos/destino', row.id]">{{ row.numero }}</a>
              @if (row.referencia) { <p-tag [value]="ui.FROM_PURCHASING" severity="secondary" /> }
            </td>
            <td>{{ row.fecha | isoDate }}</td>
            <td>{{ types[type(row.tipo)] }}</td>
            <td>{{ row.proveedorNombre }}</td>
            <td class="num">{{ row.importe | currency: 'USD' }}</td>
            <td><p-tag [value]="states[state(row.estado)]" [severity]="severity[state(row.estado)]" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }
  `,
  styles: `.actions { display: flex; flex-wrap: wrap; gap: var(--space-sm); }
    .num { text-align: right; white-space: nowrap; }`,
})
export class DestinoPageComponent {
  private readonly api = inject(CostoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = COSTOS_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly types = TIPO_COSTO;
  readonly states = COSTO_ESTADO;
  readonly severity = COSTO_SEVERITY;
  readonly rows = signal<CostoDestino[]>([]);
  readonly page = signal(0);
  readonly total = signal(0);
  readonly size = SIZE;
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  type(value: unknown): keyof typeof TIPO_COSTO { return value as keyof typeof TIPO_COSTO; }

  state(value: unknown): keyof typeof COSTO_ESTADO { return value as keyof typeof COSTO_ESTADO; }

  go(first: number): void {
    const page = Math.floor(first / SIZE);
    if (page === this.page()) return;
    this.page.set(page);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listar(this.page(), SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.rows.set(result.contenido); this.total.set(result.total); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }
}
