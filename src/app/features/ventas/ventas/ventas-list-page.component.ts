import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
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
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { Subscription, catchError, debounceTime, merge, of } from 'rxjs';
import { TIPO_DOCUMENTO_LABELS, VENTAS_UI, VENTA_ESTADO_LABELS } from '@core/constants';
import { EstadoVenta, ReservaEstadoVenta, Sucursal, VentaResumen } from '@core/models';
import { ScopeOptionsService, SessionService, VentaService } from '@core/services';
import { establishmentName } from './registers';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { VentaEstadoTagComponent } from './venta-estado-tag.component';
import { UiError, longDateTime, toIsoDate } from './venta-utils';
import { forbiddenText } from '@core/utils/api-error';
import { RequiereDirective } from '@shared/directives/requiere.directive';

const PAGE_SIZE = 20;

interface ReservationBadge { label: string; detail: string; severity: 'info' | 'warn' }

const reservationBadge = (sale: VentaResumen): ReservationBadge | null => {
  const ui = VENTAS_UI.LIST;
  if (sale.reservaEstado === 'EN_DUDA') return { label: ui.RESERVATION.EN_DUDA, detail: ui.RESERVATION_DOUBT, severity: 'warn' };
  if (sale.reservaEstado !== 'APARTADA') return null;
  const until = sale.reservaVenceEn;
  if (!until) return { label: ui.RESERVATION.APARTADA, detail: ui.RESERVATION_HELD, severity: 'info' };
  return new Date(until).getTime() > Date.now()
    ? { label: ui.RESERVATION.APARTADA, detail: ui.RESERVATION_UNTIL(longDateTime(until)), severity: 'info' }
    : { label: ui.RESERVATION_EXPIRED, detail: ui.RESERVATION_EXPIRED_AT(longDateTime(until)), severity: 'warn' };
};

@Component({
  selector: 'app-ventas-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TerceroLabelComponent, 
    ReactiveFormsModule, TableModule, ButtonModule, SelectModule, MessageModule, TooltipModule, DatePickerModule,
    InputTextModule, TagModule, CurrencyPipe, IsoDatePipe, VentaEstadoTagComponent, TerceroPickerComponent, RequiereDirective,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button *appRequiere="'ventas.precio.consultar'" [label]="pricesLabel" icon="pi pi-tags" severity="secondary" [outlined]="true" (onClick)="prices()" />
        <p-button *appRequiere="'ventas.venta.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
      </div>
    </div>

    @if (!canCreate()) {
      <div class="note"><p-message severity="info" [text]="ui.READ_ONLY_NOTE" /></div>
    }

    <div class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="stateOptions" [formControl]="state" optionLabel="label" optionValue="value"
          [placeholder]="ui.FILTER_STATE_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
        <p-select [options]="reservationOptions" [formControl]="reservation" optionLabel="label" optionValue="value"
          [placeholder]="ui.FILTER_RESERVATION_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_RESERVATION" appendTo="body" />
        <div class="customer-filter">
          <app-tercero-picker [formControl]="customer" partyRole="CLIENTE" [placeholder]="ui.FILTER_CUSTOMER_PLACEHOLDER" />
        </div>
        <p-datepicker [formControl]="from" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body"
          [placeholder]="ui.FILTER_FROM" [ariaLabel]="ui.FILTER_FROM" [maxDate]="to.value" />
        <p-datepicker [formControl]="to" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body"
          [placeholder]="ui.FILTER_TO" [ariaLabel]="ui.FILTER_TO" [minDate]="from.value" />
        @if (branchOptions().length > 1) {
          <p-select [options]="branchOptions()" [formControl]="branch" optionLabel="label" optionValue="id"
            [placeholder]="place.ALL_BRANCHES" [showClear]="true" [ariaLabel]="place.BRANCH" appendTo="body" />
        }
        @if (hasRegisterFilter()) {
          <p-select [options]="registerFilterOptions()" [formControl]="register" optionLabel="label" optionValue="id"
            [placeholder]="place.ALL_REGISTERS" [showClear]="true" [ariaLabel]="place.REGISTER" appendTo="body" />
        }
        <input pInputText type="search" [formControl]="number" [placeholder]="ui.FILTER_NUMBER_PLACEHOLDER"
          [attr.aria-label]="ui.FILTER_NUMBER" maxlength="20" class="number-filter" />
        @if (hasFilters()) {
          <p-button [label]="ui.CLEAR_FILTERS" icon="pi pi-filter-slash" severity="secondary" [text]="true"
            (onClick)="clearFilters()" />
        }
      </div>

      @if (branchesFailed()) {
        <div class="note" role="alert">
          <p-message severity="warn" [text]="place.FILTERS_ERROR" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadBranches()" />
        </div>
      }

      @if (loadError()) {
        <div class="note" role="alert">
          <p-message severity="error" [text]="loadError()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      }

      <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
        [first]="first()" [totalRecords]="total()" [loading]="loading()" [rowHover]="true" [scrollable]="true"
        styleClass="p-datatable-sm sales-table" currentPageReportTemplate="{first} - {last} de {totalRecords}"
        [showCurrentPageReport]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.NUMBER }}</th>
            <th>{{ ui.COLUMNS.CUSTOMER }}</th>
            <th>{{ ui.COLUMNS.DATE }}</th>
            <th>{{ place.COLUMN }}</th>
            <th>{{ ui.COLUMNS.DOCUMENT }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th class="num">{{ ui.COLUMNS.TOTAL }}</th>
            <th class="actions-col"><span class="sr-only">{{ common.ACTIONS }}</span></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr class="row-link" tabindex="0" [attr.aria-label]="ui.OPEN + ' ' + row.numero + (row.badge ? '. ' + row.badge.detail : '')"
            (click)="open(row.id)" (keydown.enter)="open(row.id)" (keydown.space)="open(row.id); $event.preventDefault()">
            <td class="number"><strong>{{ row.numero }}</strong></td>
            <td class="customer"><app-tercero-label [id]="row.clienteId" /></td>
            <td>{{ row.fecha | isoDate }}</td>
            <td class="place">
              @if (row.sucursal || row.puntoVenta) {
                <span>{{ row.branchName }}</span><small class="register">{{ row.registerName }}</small>
              } @else {
                <span class="unassigned">{{ place.UNASSIGNED }}</span>
              }
            </td>
            <td>{{ row.documento }}</td>
            <td class="state">
              <span class="tags">
                <app-venta-estado-tag [estado]="row.estado" />
                @if (row.badge; as badge) {
                  <p-tag [value]="badge.label" [severity]="badge.severity" [title]="badge.detail" />
                }
              </span>
            </td>
            <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
            <td class="actions-col">
              <p-button icon="pi pi-eye" [text]="true" [rounded]="true" severity="secondary"
                [pTooltip]="ui.OPEN" [ariaLabel]="ui.OPEN + ' ' + row.numero" (onClick)="open(row.id, $any($event))" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="8" class="empty-msg">
            @if (!loadError()) {
              <strong>{{ ui.EMPTY }}</strong><br />{{ hasFilters() ? ui.EMPTY_FILTERED_HINT : ui.EMPTY_HINT }}
            }
          </td></tr>
        </ng-template>
      </p-table>
    </div>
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
    .register { display: block; color: var(--p-text-muted-color); }
    .unassigned { color: var(--p-text-muted-color); }
    .tags { display: inline-flex; flex-wrap: wrap; gap: 0.35rem; }
    @media (max-width: 40rem) {
      :host ::ng-deep .sales-table thead { display: none; }
      :host ::ng-deep .sales-table table, :host ::ng-deep .sales-table tbody { display: block; width: 100%; }
      :host ::ng-deep .sales-table tbody > tr { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.35rem 0.75rem;
        padding: 0.75rem; margin-bottom: 0.75rem; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); }
      :host ::ng-deep .sales-table tbody > tr > td { display: block; border: 0; padding: 0; }
      .customer { order: 1; flex-basis: 100%; }
      .state { order: -1; }
      .place { order: 2; flex-basis: 100%; }
      .number { order: -2; }
      .actions-col { display: none !important; }
      .num { margin-left: auto; }
      .empty-msg { flex-basis: 100%; }
    }
  `,
})
export class VentasListPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly pricesLabel = VENTAS_UI.PRICES.OPEN;
  readonly ui = VENTAS_UI.LIST;
  readonly common = VENTAS_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly stateOptions = (Object.keys(VENTA_ESTADO_LABELS) as EstadoVenta[])
    .map(value => ({ value, label: VENTA_ESTADO_LABELS[value] }));

  readonly reservationOptions = (Object.keys(VENTAS_UI.LIST.RESERVATION) as ReservaEstadoVenta[])
    .map(value => ({ value, label: VENTAS_UI.LIST.RESERVATION[value] }));

  readonly state = new FormControl<EstadoVenta | null>(null);
  readonly reservation = new FormControl<ReservaEstadoVenta | null>(null);
  readonly customer = new FormControl<number | null>(null);
  readonly from = new FormControl<Date | null>(null);
  readonly to = new FormControl<Date | null>(null);
  readonly number = new FormControl('', { nonNullable: true });
  readonly branch = new FormControl<number | null>(null);
  readonly register = new FormControl<number | null>(null);

  readonly place = VENTAS_UI.ESTABLISHMENT;
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly branches = signal<readonly Sucursal[]>([]);
  readonly branchesFailed = signal(false);
  private readonly selectedBranch = signal<number | null>(null);
  readonly branchOptions = computed(() => this.branches().map(branch => ({
    id: branch.id,
    label: branch.esCasaMatriz ? this.place.HEAD_OFFICE_OPTION(branch.nombre) : branch.nombre,
  })));
  // Inactive registers stay: their past sales must still be found.
  readonly registerFilterOptions = computed(() => {
    const chosen = this.selectedBranch();
    return this.branches().filter(branch => chosen === null || branch.id === chosen)
      .flatMap(branch => branch.puntosVenta.map(register => ({
        id: register.id, label: this.place.REGISTER_OPTION(register.nombre, branch.nombre),
      })));
  });
  readonly hasRegisterFilter = computed(() => this.branches().reduce((sum, b) => sum + b.puntosVenta.length, 0) > 1);

  readonly canCreate = computed(() => this.session.can('ventas.venta.crear'));
  readonly items = signal<VentaResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly hasFilters = signal(false);

  readonly rows = computed(() => this.items().map(sale => ({
    ...sale,
    documento: TIPO_DOCUMENTO_LABELS[sale.tipoDocumento],
    badge: reservationBadge(sale),
    branchName: establishmentName(sale.sucursal),
    registerName: establishmentName(sale.puntoVenta),
  })));

  private request?: Subscription;

  private scannedNumber = '';

  constructor() {
    this.scannedNumber = this.route.snapshot.queryParamMap.get('numero')?.trim() ?? '';
    if (this.scannedNumber) {
      this.number.setValue(this.scannedNumber, { emitEvent: false });
      this.hasFilters.set(true);
    }
    merge(this.state.valueChanges, this.reservation.valueChanges, this.customer.valueChanges, this.from.valueChanges, this.to.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.number.valueChanges.pipe(debounceTime(350), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.branch.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.selectedBranch.set(id);
      // A register of another branch would leave the list empty.
      if (!this.registerFilterOptions().some(option => option.id === this.register.value)) {
        this.register.setValue(null, { emitEvent: false });
      }
      this.reload();
    });
    this.register.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.loadBranches();
  }

  loadBranches(): void {
    this.branchesFailed.set(false);
    this.scopeOptions.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branches => this.branches.set(branches),
      error: () => this.branchesFailed.set(true),
    });
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  reload(): void {
    this.hasFilters.set(this.state.value !== null || this.reservation.value !== null || this.customer.value !== null || this.from.value !== null
      || this.to.value !== null || this.number.value.trim() !== '' || this.branch.value !== null || this.register.value !== null);
    this.first.set(0);
    this.load();
  }

  clearFilters(): void {
    this.state.setValue(null, { emitEvent: false });
    this.reservation.setValue(null, { emitEvent: false });
    this.customer.setValue(null, { emitEvent: false });
    this.from.setValue(null, { emitEvent: false });
    this.to.setValue(null, { emitEvent: false });
    this.number.setValue('', { emitEvent: false });
    this.branch.setValue(null, { emitEvent: false });
    this.register.setValue(null, { emitEvent: false });
    this.selectedBranch.set(null);
    this.reload();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = this.ventas.listar({
      estado: this.state.value,
      reservaEstado: this.reservation.value,
      clienteId: this.customer.value,
      sucursalId: this.branch.value,
      puntoVentaId: this.register.value,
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
        this.openScanned(page.contenido);
      },
      error: (err: UiError) => {
        this.items.set([]);
        this.total.set(0);
        this.loadError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  private openScanned(found: VentaResumen[]): void {
    if (!this.scannedNumber) return;
    const wanted = this.scannedNumber.toLowerCase();
    this.scannedNumber = '';
    const exact = found.filter(sale => sale.numero.toLowerCase() === wanted);
    // Replaces the ?numero= entry: going back to it would open the sale again.
    if (exact.length === 1) void this.router.navigate(['/ventas/ventas', exact[0].id], { replaceUrl: true });
  }

  prices(): void { void this.router.navigate(['/ventas/precios']); }
  create(): void { void this.router.navigate(['/ventas/ventas/nueva']); }
  open(id: number, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/ventas/ventas', id]);
  }
}
