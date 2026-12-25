import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { Subscription, catchError, forkJoin, of } from 'rxjs';
import { COMPRAS_UI, ORDEN_ESTADO_LABELS } from '@core/constants';
import { EstadoOrdenCompra, OrdenCompraResumen } from '@core/models';
import { OrdenCompraService, SessionService, TerceroService } from '@core/services';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { IsoDatePipe } from './iso-date.pipe';
import { OrdenEstadoTagComponent } from './orden-estado-tag.component';
import { UiError } from './orden-utils';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-ordenes-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, TableModule, ButtonModule, SelectModule, MessageModule, TooltipModule,
    CurrencyPipe, DecimalPipe, IsoDatePipe, OrdenEstadoTagComponent, TerceroPickerComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
    </div>

    @if (!canUse()) {
      <div class="note"><p-message severity="info" [text]="ui.READ_ONLY_NOTE" /></div>
    }

    <div class="page-toolbar">
      <p-select [options]="stateOptions" [formControl]="state" optionLabel="label" optionValue="value"
        [placeholder]="ui.FILTER_STATE_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
      <div class="supplier-filter">
        <app-tercero-picker [formControl]="supplier" partyRole="PROVEEDOR" [placeholder]="ui.FILTER_SUPPLIER_PLACEHOLDER" />
      </div>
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
          <th>{{ ui.COLUMNS.SUPPLIER }}</th>
          <th>{{ ui.COLUMNS.ISSUE_DATE }}</th>
          <th>{{ ui.COLUMNS.EXPECTED_DATE }}</th>
          <th>{{ ui.COLUMNS.STATE }}</th>
          <th class="num">{{ ui.COLUMNS.TOTAL }}</th>
          <th class="num">{{ ui.COLUMNS.PENDING }}</th>
          <th class="actions-col"><span class="sr-only">{{ common.ACTIONS }}</span></th>
        </tr>
      </ng-template>
      <ng-template #body let-row>
        <tr class="row-link" tabindex="0" [attr.aria-label]="ui.OPEN + ' ' + row.numero"
          (click)="open(row.id)" (keydown.enter)="open(row.id)" (keydown.space)="open(row.id); $event.preventDefault()">
          <td><strong>{{ row.numero }}</strong></td>
          <td>{{ row.proveedor }}</td>
          <td>{{ row.fechaEmision | isoDate }}</td>
          <td>{{ row.fechaEntregaEsperada | isoDate }}</td>
          <td><app-orden-estado-tag [estado]="row.estado" /></td>
          <td class="num">
            {{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}
          </td>
          <td class="num">
            {{ row.saldoPendiente | number: '1.0-4' }} <small class="muted">{{ ui.PENDING_UNITS }}</small>
          </td>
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
  `,
  styles: `
    .supplier-filter { width: min(22rem, 100%); }
    .row-link { cursor: pointer; }
    .num { text-align: right; white-space: nowrap; }
    .actions-col { width: 4rem; text-align: right; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    .muted { color: var(--p-text-muted-color); }
    .note { margin-bottom: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  `,
})
export class OrdenesListPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ordenes = inject(OrdenCompraService);
  private readonly terceros = inject(TerceroService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly ui = COMPRAS_UI.LIST;
  readonly common = COMPRAS_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly stateOptions = (Object.keys(ORDEN_ESTADO_LABELS) as EstadoOrdenCompra[])
    .map(value => ({ value, label: ORDEN_ESTADO_LABELS[value] }));

  readonly state = new FormControl<EstadoOrdenCompra | null>(null);
  readonly supplier = new FormControl<number | null>(null);

  readonly canUse = computed(() => this.session.can('compras'));
  readonly items = signal<OrdenCompraResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  private readonly supplierNames = signal<Record<number, string>>({});
  private readonly filters = signal({ state: null as EstadoOrdenCompra | null, supplier: null as number | null });

  readonly hasFilters = computed(() => this.filters().state !== null || this.filters().supplier !== null);
  readonly rows = computed(() => this.items().map(order => ({
    ...order,
    proveedor: this.supplierNames()[order.proveedorId] ?? `#${order.proveedorId}`,
  })));

  private request?: Subscription;

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.supplier.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  reload(): void {
    this.filters.set({ state: this.state.value, supplier: this.supplier.value });
    this.first.set(0);
    this.load();
  }

  clearFilters(): void {
    this.state.setValue(null, { emitEvent: false });
    this.supplier.setValue(null, { emitEvent: false });
    this.reload();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = this.ordenes.listar({
      estado: this.state.value,
      proveedorId: this.supplier.value,
      pagina: Math.floor(this.first() / PAGE_SIZE),
      tamano: PAGE_SIZE,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.items.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
        this.enrich(page.contenido);
      },
      error: (err: UiError) => {
        this.items.set([]);
        this.total.set(0);
        this.loadError.set(err.status === 403 ? this.common.FORBIDDEN_HINT : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  create(): void { void this.router.navigate(['/compras/ordenes/nueva']); }
  open(id: number, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/compras/ordenes', id]);
  }

  private enrich(orders: OrdenCompraResumen[]): void {
    const missing = [...new Set(orders.map(o => o.proveedorId))].filter(id => !this.supplierNames()[id]);
    if (missing.length === 0) { return; }
    forkJoin(missing.map(id => this.terceros.obtenerPorId(id).pipe(catchError(() => of(null)))))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(parties => {
        const names: Record<number, string> = {};
        for (const party of parties) { if (party) { names[party.id] = party.nombre; } }
        this.supplierNames.update(current => ({ ...current, ...names }));
      });
  }
}
