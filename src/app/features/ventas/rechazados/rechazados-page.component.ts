import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TIPO_DOCUMENTO_LABELS, VENTAS_FISCAL_UI, VENTAS_UI } from '@core/constants';
import { IncidenciaResumen } from '@core/models';
import { VentaService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { Subscription } from 'rxjs';
import { UiError, longDateTime } from '../ventas/venta-utils';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-rechazados-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, MessageModule, SelectButtonModule, TableModule, TagModule, CurrencyPipe,
    RouterLink, TerceroLabelComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    <div class="surface-panel">
      <div class="page-toolbar">
        <p-selectbutton [options]="filters" [formControl]="resolved" optionLabel="label" optionValue="value"
          [allowEmpty]="false" [attr.aria-label]="ui.FILTER_LABEL" />
      </div>

      @if (loadError()) {
        <div class="note" role="alert">
          <p-message severity="error" [text]="loadError()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      }

      <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
        [first]="first()" [totalRecords]="total()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.SALE }}</th>
            <th>{{ ui.COLUMNS.CUSTOMER }}</th>
            <th>{{ ui.COLUMNS.DOCUMENT }}</th>
            <th class="num">{{ ui.COLUMNS.TOTAL }}</th>
            <th>{{ ui.COLUMNS.CAUSE }}</th>
            <th>{{ ui.COLUMNS.REASON }}</th>
            <th>{{ ui.COLUMNS.DEADLINE }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><a class="link" [routerLink]="['/ventas/ventas', row.ventaId]" [attr.aria-label]="ui.VIEW_SALE + ' ' + row.ventaNumero">{{ row.ventaNumero }}</a></td>
            <td><app-tercero-label [id]="row.clienteId" /></td>
            <td>{{ row.document }}</td>
            <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
            <td>{{ row.cause }}</td>
            <td class="reason">{{ row.motivo || common.NO_VALUE }}</td>
            <td>{{ row.deadline }}
              @if (row.fueraDePlazo) { <p-tag [value]="ui.OVERDUE" severity="warn" /> }
            </td>
            <td><p-tag [value]="row.state" [severity]="row.severity" /></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="8" class="empty-msg">
            @if (!loadError()) { {{ emptyText() }} }
          </td></tr>
        </ng-template>
      </p-table>
    </div>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .reason { min-width: 14rem; }
    .link { color: var(--p-primary-color); font-weight: 600; white-space: nowrap; }
    .note { margin-bottom: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
  `,
})
export class RechazadosPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);

  readonly ui = VENTAS_FISCAL_UI;
  readonly common = VENTAS_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly filters = [
    { value: false, label: VENTAS_FISCAL_UI.SHOW_PENDING },
    { value: true, label: VENTAS_FISCAL_UI.SHOW_RESOLVED },
  ];
  readonly resolved = new FormControl(false, { nonNullable: true });
  private readonly showingResolved = signal(false);
  readonly items = signal<IncidenciaResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly emptyText = computed(() => this.showingResolved() ? this.ui.EMPTY_RESOLVED : this.ui.EMPTY);
  readonly rows = computed(() => this.items().map(item => ({
    ...item,
    document: TIPO_DOCUMENTO_LABELS[item.tipoDocumento],
    cause: VENTAS_FISCAL_UI.CAUSES[item.causa],
    deadline: longDateTime(item.venceEn),
    state: VENTAS_FISCAL_UI.STATES[item.estado],
    severity: item.estado === 'RESUELTA' ? 'success' as const : item.estado === 'ABIERTA' ? 'danger' as const : 'warn' as const,
  })));

  private request?: Subscription;

  constructor() {
    this.resolved.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      this.showingResolved.set(value);
      this.first.set(0);
      this.load();
    });
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = this.ventas.incidencias(this.resolved.value, Math.floor(this.first() / PAGE_SIZE), PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.items.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.items.set([]);
          this.total.set(0);
          this.loadError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }
}
