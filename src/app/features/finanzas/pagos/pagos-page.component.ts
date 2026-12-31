import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { PAGOS_UI, REGLAS_PAGO_UI } from '@core/constants';
import { EstadoPago, FormaPago, PagoResumen, PoliticaPago } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-pagos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, MessageModule, TableModule,
    TagModule, ToastModule, RequiereDirective, DataDialogComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button *appRequiere="'finanzas.politica.gestionar'" [label]="rules.BUTTON" icon="pi pi-sliders-h" severity="secondary"
          [outlined]="true" (onClick)="openRules()" />
        <p-button *appRequiere="'finanzas.pago.registrar'" [label]="ui.NEW" icon="pi pi-plus" routerLink="/finanzas/pagos/nuevo" />
      </div>
    </div>
    <app-data-dialog [(visible)]="rulesVisible" [heading]="rules.TITLE" [confirmLabel]="rules.SAVE" [fields]="ruleFields()"
      [busy]="command.busy()" [failure]="command.failure()" [error]="command.error()" (confirmed)="saveRules($event)" />

    @if (error()) {
      <div role="alert"><p-message severity="error" [text]="error()!" />
        <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else {
      <div class="surface-panel">
      <p-table [value]="rows()" [loading]="loading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
        [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.SUPPLIER }}</th><th>{{ ui.METHOD }}</th>
            <th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><a [routerLink]="['/finanzas/pagos', row.id]">{{ row.numero }}</a></td>
            <td>{{ row.fecha | isoDate }}</td>
            <td>{{ row.proveedorCodigo }} · {{ row.proveedorNombre }}</td>
            <td>{{ ui.METHOD_LABELS[method(row.formaPago)] }}</td>
            <td class="num">{{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
            <td><p-tag [value]="ui.STATES[state(row.estado)]" [severity]="ui.SEVERITY[state(row.estado)]" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    .header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  `,
})
export class PagosPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = PAGOS_UI;
  readonly size = 20;
  readonly rules = REGLAS_PAGO_UI;
  readonly command = injectCommand();
  readonly rulesVisible = signal(false);
  readonly policy = signal<PoliticaPago | null>(null);
  readonly ruleFields = computed<DataField[]>(() => [
    { key: 'separar', label: REGLAS_PAGO_UI.SEPARATION, type: 'checkbox', value: this.policy()?.separarRegistroYPago },
    { key: 'monto', label: REGLAS_PAGO_UI.APPROVAL_AMOUNT, type: 'money', min: 0, value: this.policy()?.montoAprobacion },
  ]);
  readonly rows = signal<PagoResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  state(value: unknown): EstadoPago { return value as EstadoPago; }

  method(value: unknown): FormaPago { return value as FormaPago; }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.pagos(this.first() / this.size, this.size).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.rows.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  openRules(): void {
    this.command.clear();
    this.api.politica().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: policy => {
        this.policy.set(policy);
        this.rulesVisible.set(true);
      },
      error: () => this.error.set(this.ui.LOAD_ERROR),
    });
  }

  saveRules(values: DataValues): void {
    this.command.run(this.api.guardarPolitica(values['separar'] as boolean, values['monto'] as number | null), this.rules.SAVED,
      () => this.rulesVisible.set(false));
  }
}
