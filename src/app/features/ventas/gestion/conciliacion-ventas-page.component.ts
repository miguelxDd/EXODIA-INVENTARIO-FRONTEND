import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { VENTAS_CONCILIACION_UI } from '@core/constants';
import { ConciliacionCajaVentas, ConciliacionVentas, DiferenciaVenta } from '@core/models';
import { VentaCajaService, VentaGestionService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UiError, errorText, toIsoDate } from '../ventas/venta-utils';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

const DAY = 86_400_000;
const RECEIVABLE = 'SIN_CUENTA_POR_COBRAR';

@Component({
  selector: 'app-conciliacion-ventas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, MessageModule, TableModule, TabsModule, TagModule,
    LoadErrorComponent, RequiereDirective, TerceroLabelComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [outlined]="true" (onClick)="refresh()" />
    </div>

    <div class="surface-panel">
    <p-tabs [value]="tab()" (valueChange)="select($event)">
      <p-tablist>
        <p-tab value="sales">{{ ui.TABS.SALES }}</p-tab>
        <p-tab value="cash">{{ ui.TABS.CASH }}</p-tab>
      </p-tablist>
      <p-tabpanels>
        <p-tabpanel value="sales">
          @if (loadError()) { <app-load-error [message]="loadError()!" (retry)="load()" /> }
          @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
          @if (notice()) { <p-message severity="info" [text]="notice()!" role="status" /> }
          @if (summary().length) {
            <div class="summary" role="group" [attr.aria-label]="ui.COLUMNS.PROBLEM">
              <button type="button" class="chip" [class.active]="kind() === null" [attr.aria-pressed]="kind() === null" (click)="filter(null)">
                {{ ui.ALL }}
              </button>
              @for (item of summary(); track item.tipo) {
                <button type="button" class="chip" [class.active]="kind() === item.tipo" [attr.aria-pressed]="kind() === item.tipo"
                  (click)="filter(item.tipo)">
                  <strong>{{ item.label }}</strong>
                  <span>{{ item.cantidad }} · {{ item.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</span>
                </button>
              }
            </div>
          }
          @if (!loadError()) {
            <p-table [value]="rows()" [loading]="loading()" [scrollable]="true">
              <ng-template #header>
                <tr><th>{{ ui.COLUMNS.SALE }}</th><th>{{ ui.COLUMNS.CUSTOMER }}</th><th>{{ ui.COLUMNS.PROBLEM }}</th>
                  <th>{{ ui.COLUMNS.DATE }}</th><th class="num">{{ ui.COLUMNS.TOTAL }}</th><th></th></tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td><a [routerLink]="['/ventas/ventas', row.ventaId]">{{ row.numero }}</a></td>
                  <td>@if (row.clienteNombre) { {{ row.clienteNombre }} } @else { <app-tercero-label [id]="row.clienteId" /> }</td>
                  <td>
                    <p-tag [value]="row.severityLabel" [severity]="row.gravedad === 'INCIDENCIA' ? 'danger' : 'warn'" />
                    {{ row.detalle }}
                    @if (row.error) { <small class="block muted">{{ row.error }}</small> }
                    @if (row.balance !== undefined) {
                      <small class="block">{{ ui.BALANCE((row.balance | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}</small>
                    }
                  </td>
                  <td>{{ row.date }}</td>
                  <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                  <td>
                    <p-button *appRequiere="'ventas.conciliacion.resolver'" [label]="row.action" size="small" severity="secondary"
                      [outlined]="true" [loading]="busy() === row.ventaId" [ariaLabel]="row.actionAria" (onClick)="reconcile(row)" />
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage><tr><td colspan="6">{{ ui.EMPTY }}</td></tr></ng-template>
            </p-table>
          }
        </p-tabpanel>

        <p-tabpanel value="cash">
          <div class="page-toolbar">
            <label for="cc-desde">{{ ui.FROM }}</label>
            <p-datepicker appFechaInicial inputId="cc-desde" dateFormat="dd/mm/yy" [ngModel]="from()" (ngModelChange)="from.set($event)" />
            <label for="cc-hasta">{{ ui.TO }}</label>
            <p-datepicker appFechaInicial inputId="cc-hasta" dateFormat="dd/mm/yy" [ngModel]="to()" (ngModelChange)="to.set($event)" />
            <p-button [label]="ui.CONSULT" icon="pi pi-search" [loading]="cashLoading()" [disabled]="!rangeValid()" (onClick)="loadCash()" />
          </div>
          @if (tooLong()) { <p-message severity="warn" [text]="ui.RANGE_TOO_LONG" role="alert" /> }
          @if (cashError()) { <app-load-error [message]="cashError()!" (retry)="loadCash()" /> }
          @if (cash(); as c) {
            <p class="muted" role="status">{{ ui.COMPARED(c.comparados) }}</p>
            <p-table [value]="cashRows()" [scrollable]="true">
              <ng-template #header>
                <tr><th>{{ ui.CASH_COLUMNS.TYPE }}</th><th>{{ ui.CASH_COLUMNS.REFERENCE }}</th><th>{{ ui.CASH_COLUMNS.SALE }}</th>
                  <th>{{ ui.CASH_COLUMNS.SHIFT }}</th><th class="num">{{ ui.CASH_COLUMNS.SALES }}</th>
                  <th class="num">{{ ui.CASH_COLUMNS.CASH }}</th></tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td>{{ row.typeLabel }}</td>
                  <td>{{ row.referencia }}</td>
                  <td>@if (row.ventaId) { <a [routerLink]="['/ventas/ventas', row.ventaId]">{{ row.numero }}</a> }</td>
                  <td>{{ row.turnoNumero }}</td>
                  <td class="num">{{ row.importeVentas | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                  <td class="num">{{ row.importeCaja | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                </tr>
              </ng-template>
              <ng-template #emptymessage><tr><td colspan="6">{{ ui.CASH_EMPTY }}</td></tr></ng-template>
            </p-table>
          }
        </p-tabpanel>
      </p-tabpanels>
    </p-tabs>
    </div>
  `,
  styles: `
    .summary { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .chip { display: flex; flex-direction: column; align-items: flex-start; gap: 0.15rem; padding: 0.5rem 0.75rem; cursor: pointer;
      font: inherit; color: inherit; background: var(--p-content-background); border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius); }
    .chip.active { border-color: var(--p-primary-color); }
    .num { text-align: right; white-space: nowrap; }
    .block { display: block; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ConciliacionVentasPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaGestionService);
  private readonly caja = inject(VentaCajaService);
  private readonly balances = signal<ReadonlyMap<number, number>>(new Map());

  readonly ui = VENTAS_CONCILIACION_UI;
  readonly tab = signal<'sales' | 'cash'>('sales');
  private readonly data = signal<ConciliacionVentas | null>(null);
  readonly kind = signal<string | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly busy = signal<number | null>(null);
  readonly from = signal<Date | null>(new Date(businessNow().getTime() - 30 * DAY));
  readonly to = signal<Date | null>(businessNow());
  readonly cash = signal<ConciliacionCajaVentas | null>(null);
  readonly cashLoading = signal(false);
  readonly cashError = signal<string | null>(null);

  readonly summary = computed(() => (this.data()?.resumen ?? []).map(item => ({
    ...item, label: VENTAS_CONCILIACION_UI.TYPES[item.tipo] ?? item.tipo,
  })));
  readonly rows = computed(() => (this.data()?.diferencias ?? [])
    .filter(row => this.kind() === null || row.tipo === this.kind())
    .map(row => ({
      ...row,
      severityLabel: VENTAS_CONCILIACION_UI.SEVERITIES[row.gravedad],
      date: row.fecha.slice(0, 10).split('-').reverse().join('/'),
      action: row.tipo === RECEIVABLE ? VENTAS_CONCILIACION_UI.SEND_RECEIVABLE : VENTAS_CONCILIACION_UI.RECONCILE,
      actionAria: (row.tipo === RECEIVABLE ? VENTAS_CONCILIACION_UI.SEND_RECEIVABLE_ARIA : VENTAS_CONCILIACION_UI.RECONCILE_ARIA)(row.numero),
      balance: row.tipo === RECEIVABLE ? this.balances().get(row.ventaId) : undefined,
    })));
  readonly cashRows = computed(() => (this.cash()?.diferencias ?? []).map(row => ({
    ...row, typeLabel: VENTAS_CONCILIACION_UI.CASH_TYPES[row.tipo],
  })));
  readonly tooLong = computed(() => {
    const from = this.from();
    const to = this.to();
    return !!from && !!to && Math.round((to.getTime() - from.getTime()) / DAY) > 92;
  });
  readonly rangeValid = computed(() => !!this.from() && !!this.to() && this.from()! <= this.to()! && !this.tooLong());

  constructor() { this.load(); }

  select(value: string | number | undefined): void {
    this.tab.set(value as 'sales' | 'cash');
    if (value === 'cash' && !this.cash() && !this.cashLoading()) this.loadCash();
  }

  refresh(): void {
    if (this.tab() === 'cash') this.loadCash();
    else this.load();
  }

  filter(kind: string | null): void { this.kind.set(kind); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ventas.conciliacion().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.data.set(data);
        this.loading.set(false);
        this.loadBalances(data);
      },
      error: (err: UiError) => {
        this.loading.set(false);
        this.loadError.set(errorText(err, this.ui.LOAD_ERROR));
      },
    });
  }

  // What goes to Finance is what is left to collect, which the difference itself does not bring.
  private loadBalances(data: ConciliacionVentas): void {
    for (const row of data.diferencias.filter(d => d.tipo === RECEIVABLE)) {
      this.caja.cobros(row.ventaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: state => this.balances.update(map => new Map(map).set(row.ventaId, state.pendiente)),
        error: () => {},
      });
    }
  }

  reconcile(row: DiferenciaVenta): void {
    this.busy.set(row.ventaId);
    this.error.set(null);
    this.notice.set(null);
    this.ventas.conciliarVenta(row.ventaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(null);
        this.notice.set(this.ui.RECONCILED(row.numero));
        this.load();
      },
      error: (err: UiError) => {
        this.busy.set(null);
        this.error.set(errorText(err, this.ui.ERROR));
      },
    });
  }

  loadCash(): void {
    if (!this.rangeValid()) return;
    this.cashLoading.set(true);
    this.cashError.set(null);
    this.ventas.conciliacionCaja(toIsoDate(this.from()!), toIsoDate(this.to()!)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: cash => {
        this.cashLoading.set(false);
        this.cash.set(cash);
      },
      error: (err: UiError) => {
        this.cashLoading.set(false);
        this.cash.set(null);
        this.cashError.set(err.status === 503 ? this.ui.CASH_UNAVAILABLE : errorText(err, this.ui.LOAD_ERROR));
      },
    });
  }
}
