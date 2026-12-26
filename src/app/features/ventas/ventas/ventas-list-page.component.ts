import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { Subscription, catchError, debounceTime, forkJoin, merge, of } from 'rxjs';
import { TIPO_DOCUMENTO_LABELS, VENTAS_UI, VENTA_ESTADO_LABELS } from '@core/constants';
import { EstadoVenta, VentaResumen } from '@core/models';
import { SessionService, TerceroService, VentaService } from '@core/services';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { VentaEstadoTagComponent } from './venta-estado-tag.component';
import { UiError, toIsoDate } from './venta-utils';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-ventas-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, TableModule, ButtonModule, SelectModule, MessageModule, TooltipModule, DatePickerModule,
    InputTextModule, CurrencyPipe, IsoDatePipe, VentaEstadoTagComponent, TerceroPickerComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button [label]="pricesLabel" icon="pi pi-tags" severity="secondary" [outlined]="true" (onClick)="prices()" />
        <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
      </div>
    </div>

    @if (!canUse()) {
      <div class="note"><p-message severity="info" [text]="ui.READ_ONLY_NOTE" /></div>
    }

    <div class="page-toolbar">
      <p-select [options]="stateOptions" [formControl]="state" optionLabel="label" optionValue="value"
        [placeholder]="ui.FILTER_STATE_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
      <div class="customer-filter">
        <app-tercero-picker [formControl]="customer" partyRole="CLIENTE" [placeholder]="ui.FILTER_CUSTOMER_PLACEHOLDER" />
      </div>
      <p-datepicker [formControl]="from" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body"
        [placeholder]="ui.FILTER_FROM" [ariaLabel]="ui.FILTER_FROM" [maxDate]="to.value" />
      <p-datepicker [formControl]="to" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body"
        [placeholder]="ui.FILTER_TO" [ariaLabel]="ui.FILTER_TO" [minDate]="from.value" />
      <input pInputText type="search" [formControl]="number" [placeholder]="ui.FILTER_NUMBER_PLACEHOLDER"
        [attr.aria-label]="ui.FILTER_NUMBER" maxlength="20" class="number-filter" />
      @if (hasFilters()) {
        <p-button [label]="ui.CLEAR_FILTERS" icon="pi pi-filter-slash" severity="secondary" [text]="true"
          (onClick)="clearFilters()" />
      }
    </div>

    @if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    }

    <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
      [first]="first()" [totalRecords]="total()" [loading]="loading()" [rowHover]="true" [scrollable]="true"
      styleClass="p-datatable-sm" currentPageReportTemplate="{first} - {last} de {totalRecords}"
      [showCurrentPageReport]="true">
      <ng-template #header>
        <tr>
          <th>{{ ui.COLUMNS.NUMBER }}</th>
          <th>{{ ui.COLUMNS.CUSTOMER }}</th>
          <th>{{ ui.COLUMNS.DATE }}</th>
          <th>{{ ui.COLUMNS.DOCUMENT }}</th>
          <th>{{ ui.COLUMNS.STATE }}</th>
          <th class="num">{{ ui.COLUMNS.TOTAL }}</th>
          <th class="actions-col"><span class="sr-only">{{ common.ACTIONS }}</span></th>
        </tr>
      </ng-template>
      <ng-template #body let-row>
        <tr class="row-link" tabindex="0" [attr.aria-label]="ui.OPEN + ' ' + row.numero"
          (click)="open(row.id)" (keydown.enter)="open(row.id)" (keydown.space)="open(row.id); $event.preventDefault()">
          <td><strong>{{ row.numero }}</strong></td>
          <td>{{ row.cliente }}</td>
          <td>{{ row.fecha | isoDate }}</td>
          <td>{{ row.documento }}</td>
          <td><app-venta-estado-tag [estado]="row.estado" /></td>
          <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
          <td class="actions-col">
            <p-button icon="pi pi-eye" [text]="true" [rounded]="true" severity="secondary"
              [pTooltip]="ui.OPEN" [ariaLabel]="ui.OPEN + ' ' + row.numero" (onClick)="open(row.id, $any($event))" />
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="7" class="empty-msg">
          @if (!loadError()) {
            <strong>{{ ui.EMPTY }}</strong><br />{{ hasFilters() ? ui.EMPTY_FILTERED_HINT : ui.EMPTY_HINT }}
          }
        </td></tr>
      </ng-template>
    </p-table>
  `,
  styles: `
    .customer-filter { width: min(20rem, 100%); }
    .number-filter { width: 10rem; }
    .header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .row-link { cursor: pointer; }
    .num { text-align: right; white-space: nowrap; }
    .actions-col { width: 4rem; text-align: right; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    .note { margin-bottom: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  `,
})
export class VentasListPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly terceros = inject(TerceroService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly pricesLabel = VENTAS_UI.PRICES.OPEN;
  readonly ui = VENTAS_UI.LIST;
  readonly common = VENTAS_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly stateOptions = (Object.keys(VENTA_ESTADO_LABELS) as EstadoVenta[])
    .map(value => ({ value, label: VENTA_ESTADO_LABELS[value] }));

  readonly state = new FormControl<EstadoVenta | null>(null);
  readonly customer = new FormControl<number | null>(null);
  readonly from = new FormControl<Date | null>(null);
  readonly to = new FormControl<Date | null>(null);
  readonly number = new FormControl('', { nonNullable: true });

  readonly canUse = computed(() => this.session.can('ventas'));
  readonly items = signal<VentaResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly hasFilters = signal(false);
  private readonly customerNames = signal<Record<number, string>>({});

  readonly rows = computed(() => this.items().map(sale => ({
    ...sale,
    cliente: this.customerNames()[sale.clienteId] ?? `#${sale.clienteId}`,
    documento: TIPO_DOCUMENTO_LABELS[sale.tipoDocumento],
  })));

  private request?: Subscription;

  private scannedNumber = '';

  constructor() {
    this.scannedNumber = this.route.snapshot.queryParamMap.get('numero')?.trim() ?? '';
    if (this.scannedNumber) {
      this.number.setValue(this.scannedNumber, { emitEvent: false });
      this.hasFilters.set(true);
    }
    merge(this.state.valueChanges, this.customer.valueChanges, this.from.valueChanges, this.to.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.number.valueChanges.pipe(debounceTime(350), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  reload(): void {
    this.hasFilters.set(this.state.value !== null || this.customer.value !== null || this.from.value !== null
      || this.to.value !== null || this.number.value.trim() !== '');
    this.first.set(0);
    this.load();
  }

  clearFilters(): void {
    this.state.setValue(null, { emitEvent: false });
    this.customer.setValue(null, { emitEvent: false });
    this.from.setValue(null, { emitEvent: false });
    this.to.setValue(null, { emitEvent: false });
    this.number.setValue('', { emitEvent: false });
    this.reload();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = this.ventas.listar({
      estado: this.state.value,
      clienteId: this.customer.value,
      desde: this.from.value ? toIsoDate(this.from.value) : null,
      hasta: this.to.value ? toIsoDate(this.to.value) : null,
      q: this.number.value,
      pagina: Math.floor(this.first() / PAGE_SIZE),
      tamano: PAGE_SIZE,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.items.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
        this.enrich(page.contenido);
        this.openScanned(page.contenido);
      },
      error: (err: UiError) => {
        this.items.set([]);
        this.total.set(0);
        this.loadError.set(err.status === 403 ? this.common.FORBIDDEN_HINT : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  private openScanned(found: VentaResumen[]): void {
    if (!this.scannedNumber) return;
    const wanted = this.scannedNumber.toLowerCase();
    this.scannedNumber = '';
    const exact = found.filter(sale => sale.numero.toLowerCase() === wanted);
    if (exact.length === 1) this.open(exact[0].id);
  }

  prices(): void { void this.router.navigate(['/ventas/precios']); }
  create(): void { void this.router.navigate(['/ventas/ventas/nueva']); }
  open(id: number, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/ventas/ventas', id]);
  }

  private enrich(sales: VentaResumen[]): void {
    const missing = [...new Set(sales.map(s => s.clienteId))].filter(id => !this.customerNames()[id]);
    if (missing.length === 0 || !this.session.canReadCatalog()) { return; }
    forkJoin(missing.map(id => this.terceros.obtenerPorId(id).pipe(catchError(() => of(null)))))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(parties => {
        const names: Record<number, string> = {};
        for (const party of parties) { if (party) { names[party.id] = party.nombre; } }
        this.customerNames.update(current => ({ ...current, ...names }));
      });
  }
}
