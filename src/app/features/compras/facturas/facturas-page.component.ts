import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription, merge } from 'rxjs';
import { COMPRAS_UI, FACTURA_SEVERITY, FACTURA_UI, FISCAL_SEVERITY, FISCAL_UI, AGRUPADA_UI } from '@core/constants';
import { EstadoFactura, EstadoFiscal, EstadoSincronizacion, FacturaResumen } from '@core/models';
import { FacturaProveedorService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-facturas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, MessageModule, SelectModule, TableModule,
    TagModule, TerceroLabelComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'compras.factura.registrar'" [label]="grouped.ENTRY" icon="pi pi-clone" severity="secondary"
        [outlined]="true" (onClick)="createGrouped()" />
      <p-button *appRequiere="'compras.factura.registrar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
    </div>
    <section class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="states" [formControl]="state" optionLabel="label" optionValue="value" [placeholder]="ui.ALL_STATES"
          [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
        <label class="check"><p-checkbox [formControl]="pendingOnly" [binary]="true" /> {{ ui.ONLY_PENDING }}</label>
      </div>

      @if (error()) {
        <div role="alert"><p-message severity="error" [text]="error()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      } @else {
        <p-table [value]="invoices()" [loading]="loading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.FIELDS.NUMBER }}</th><th>{{ ui.FIELDS.SUPPLIER }}</th><th>{{ ui.FIELDS.DOCUMENT }}</th>
              <th>{{ ui.FIELDS.ORDER }}</th><th>{{ ui.FIELDS.DATE }}</th><th class="num">{{ ui.FIELDS.TOTAL }}</th>
              <th>{{ ui.FIELDS.STATE }}</th><th>{{ fiscal.COLUMN }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/facturas', row.id]">{{ row.numero }}</a>
                @if (row.clase === 'GASTO') { <p-tag [value]="ui.KINDS.GASTO" severity="info" /> }
              </td>
              <td><app-tercero-label [id]="row.proveedorId" /></td>
              <td class="doc">{{ row.numeroDocumento }}</td>
              <td>{{ row.ordenNumero }}</td>
              <td>{{ row.fechaEmision | isoDate }}</td>
              <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td>
                <p-tag [value]="ui.STATES[asState(row.estado)]" [severity]="severity[asState(row.estado)]" />
                @if (row.sincronizacion === 'PENDIENTE' || row.sincronizacion === 'FALLIDA') {
                  <p-tag [value]="ui.SYNC[asSync(row.sincronizacion)]" [severity]="row.sincronizacion === 'FALLIDA' ? 'danger' : 'warn'" />
                }
                @if (row.cuentaPorPagar === 'PENDIENTE' || row.cuentaPorPagar === 'FALLIDA') {
                  <p-tag [value]="ui.PAYABLE_SYNC[asSync(row.cuentaPorPagar)]" [severity]="row.cuentaPorPagar === 'FALLIDA' ? 'danger' : 'warn'" />
                }
              </td>
              <td>
                @if (row.estadoFiscal) {
                  <p-tag [value]="fiscal.STATES[asFiscal(row.estadoFiscal)]" [severity]="fiscalSeverity[asFiscal(row.estadoFiscal)]" />
                } @else { {{ common.NO_VALUE }} }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="8" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .doc { overflow-wrap: anywhere; }
    .check { display: inline-flex; align-items: center; gap: 0.5rem; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class FacturasPageComponent {
  private readonly invoicesApi = inject(FacturaProveedorService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly ui = FACTURA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly severity = FACTURA_SEVERITY;
  readonly size = 20;
  readonly fiscal = FISCAL_UI;
  readonly fiscalSeverity = FISCAL_SEVERITY;
  readonly states = Object.entries(FACTURA_UI.STATES).filter(([value]) => value !== 'REGISTRADA')
    .map(([value, label]) => ({ value: value as EstadoFactura, label }));
  readonly state = new FormControl<EstadoFactura | null>(null);
  readonly pendingOnly = new FormControl(false, { nonNullable: true });
  readonly invoices = signal<FacturaResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    merge(this.state.valueChanges, this.pendingOnly.valueChanges).pipe(takeUntilDestroyed()).subscribe(() => {
      this.first.set(0);
      this.load();
    });
    this.load();
  }

  asState(value: unknown): EstadoFactura { return value as EstadoFactura; }

  asFiscal(value: unknown): EstadoFiscal { return value as EstadoFiscal; }

  asSync(value: unknown): EstadoSincronizacion { return value as EstadoSincronizacion; }

  readonly grouped = AGRUPADA_UI;
  createGrouped(): void { void this.router.navigate(['/compras', 'facturas', 'agrupada']); }
  create(): void { void this.router.navigate(['/compras', 'facturas', 'nueva']); }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.invoicesApi.listar(this.state.value, this.pendingOnly.value, this.first() / this.size, this.size)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.invoices.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }
}
