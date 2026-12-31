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

const SIZE = 20;

@Component({
  selector: 'app-destino-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, RouterLink, ButtonModule, TableModule, TagModule, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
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
      <p-table [value]="rows()" [loading]="loading()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.SUPPLIER }}</th>
            <th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><a [routerLink]="['/costos/destino', row.id]">{{ row.numero }}</a></td>
            <td>{{ row.fecha }}</td>
            <td>{{ types[type(row.tipo)] }}</td>
            <td>{{ row.proveedorNombre }}</td>
            <td class="num">{{ row.importe | currency: 'USD' }}</td>
            <td><p-tag [value]="states[state(row.estado)]" [severity]="severity[state(row.estado)]" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      @if (page() > 0 || full()) {
        <div class="action-buttons">
          <p-button [label]="ui.PREVIOUS" icon="pi pi-chevron-left" [text]="true" [disabled]="page() === 0" (onClick)="go(-1)" />
          <p-button [label]="ui.NEXT" icon="pi pi-chevron-right" iconPos="right" [text]="true" [disabled]="!full()" (onClick)="go(1)" />
        </div>
      }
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
  readonly types = TIPO_COSTO;
  readonly states = COSTO_ESTADO;
  readonly severity = COSTO_SEVERITY;
  readonly rows = signal<CostoDestino[]>([]);
  readonly page = signal(0);
  readonly full = signal(false);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  type(value: unknown): keyof typeof TIPO_COSTO { return value as keyof typeof TIPO_COSTO; }

  state(value: unknown): keyof typeof COSTO_ESTADO { return value as keyof typeof COSTO_ESTADO; }

  go(delta: number): void {
    this.page.update(p => p + delta);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listar(this.page(), SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => { this.rows.set(rows); this.full.set(rows.length === SIZE); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }
}
