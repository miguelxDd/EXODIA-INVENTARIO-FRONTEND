import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { SkeletonModule } from 'primeng/skeleton';
import { Observable, Subscription, catchError, expand, map, of, reduce } from 'rxjs';
import { COMPRAS_UI, EMISION_UI, ORDEN_ESTADO_LABELS } from '@core/constants';
import { ComprasPagina, EstadoEmisionOrden, EstadoOrdenCompra, OrdenCompraResumen, Sucursal } from '@core/models';
import { EmisionOrdenService, EquivalenciaCacheService, OrdenCompraService, ScopeOptionsService, SessionService } from '@core/services';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from './iso-date.pipe';
import { OrdenDestinoComponent } from './orden-destino.component';
import { OrdenEstadoTagComponent } from './orden-estado-tag.component';
import { OrdenSaldoCacheService } from './orden-saldo-cache.service';
import { UiError, pendingText } from './orden-utils';
import { forbiddenText } from '@core/utils/api-error';

const PAGE_SIZE = 20;
const SCAN_PAGE_SIZE = 100;
const SCAN_MAX_PAGES = 10;

@Component({
  selector: 'app-ordenes-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [OrdenSaldoCacheService, EquivalenciaCacheService],
  imports: [TagModule, TerceroLabelComponent, RequiereDirective,
    ReactiveFormsModule, TableModule, ButtonModule, SelectModule, MessageModule, TooltipModule,
    CurrencyPipe, SkeletonModule, IsoDatePipe, OrdenDestinoComponent, OrdenEstadoTagComponent, TerceroPickerComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'compras.orden.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="create()" />
    </div>

    <section class="surface-panel">
      @if (!canCreate()) {
        <div class="note"><p-message severity="info" [text]="ui.READ_ONLY_NOTE" /></div>
      }

      <div class="page-toolbar">
        <p-select [options]="stateOptions" [formControl]="state" optionLabel="label" optionValue="value"
          [placeholder]="ui.FILTER_STATE_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
        <div class="supplier-filter">
          <app-tercero-picker [formControl]="supplier" partyRole="PROVEEDOR" [placeholder]="ui.FILTER_SUPPLIER_PLACEHOLDER" />
        </div>
        @if (showBranch()) {
          <p-select [options]="branchOptions()" [formControl]="branch" optionLabel="label" optionValue="id"
            [placeholder]="branchPlaceholder()" [showClear]="true" [filter]="branchOptions().length > 8" filterBy="label"
            [ariaLabel]="ui.FILTER_BRANCH" appendTo="body" />
        }
        @if (numberFilter()) {
          <span class="number-filter">{{ ui.FILTER_NUMBER }}: <strong>{{ numberFilter() }}</strong></span>
        }
        @if (hasFilters()) {
          <p-button [label]="ui.CLEAR_FILTERS" icon="pi pi-filter-slash" severity="secondary" [text]="true"
            (onClick)="clearFilters()" />
        }
      </div>

      @if (branchesFailed()) {
        <div class="note" role="alert">
          <p-message severity="warn" [text]="common.BRANCHES_ERROR" />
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
        styleClass="p-datatable-sm" currentPageReportTemplate="{first} - {last} de {totalRecords}"
        [showCurrentPageReport]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.NUMBER }}</th>
            <th>{{ ui.COLUMNS.SUPPLIER }}</th>
            @if (showBranchColumn()) { <th>{{ ui.COLUMNS.BRANCH }}</th> }
            <th>{{ ui.COLUMNS.WAREHOUSE }}</th>
            <th>{{ ui.COLUMNS.ISSUE_DATE }}</th>
            <th>{{ ui.COLUMNS.EXPECTED_DATE }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th>{{ emissionUi.COLUMN }}</th>
            <th class="num">{{ ui.COLUMNS.TOTAL }}</th>
            <th class="num">{{ ui.COLUMNS.PENDING }}</th>
            <th class="actions-col"><span class="sr-only">{{ common.ACTIONS }}</span></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr class="row-link" tabindex="0" [attr.aria-label]="ui.OPEN + ' ' + row.numero"
            (click)="open(row.id)" (keydown.enter)="open(row.id)" (keydown.space)="open(row.id); $event.preventDefault()">
            <td><strong>{{ row.numero }}</strong></td>
            <td><app-tercero-label [id]="row.proveedorId" /></td>
            @if (showBranchColumn()) { <td>{{ row.sucursal?.nombre ?? common.UNKNOWN_BRANCH }}</td> }
            <td><app-orden-destino [id]="row.bodegaDestinoId" [warehouse]="row.bodegaDestino" /></td>
            <td>{{ row.fechaEmision | isoDate }}</td>
            <td>{{ row.fechaEntregaEsperada | isoDate }}</td>
            <td><app-orden-estado-tag [estado]="row.estado" /></td>
            <td>
              @if (emissions().get(row.id); as emission) {
                <p-tag [value]="emissionUi.STATES[emission.estado]" [severity]="emissionUi.SEVERITY[emission.estado]" />
              } @else {
                {{ common.NO_VALUE }}
              }
            </td>
            <td class="num">
              {{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}
            </td>
            <td class="num">
              @if (row.pending === null) {
                <p-skeleton width="5rem" />
              } @else {
                {{ row.pending }}
              }
            </td>
            <td class="actions-col">
              <p-button icon="pi pi-eye" [text]="true" [rounded]="true" severity="secondary"
                [pTooltip]="ui.OPEN" [ariaLabel]="ui.OPEN + ' ' + row.numero" (onClick)="open(row.id, $any($event))" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td [attr.colspan]="showBranchColumn() ? 11 : 10" class="empty-msg">
            @if (!loadError()) {
              <strong>{{ ui.EMPTY }}</strong><br />{{ hasFilters() ? ui.EMPTY_FILTERED_HINT : ui.EMPTY_HINT }}
            }
          </td></tr>
        </ng-template>
      </p-table>
    </section>
  `,
  styles: `
    .supplier-filter { width: min(22rem, 100%); }
    .number-filter { align-self: center; }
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
  private readonly session = inject(SessionService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly balances = inject(OrdenSaldoCacheService);
  private readonly units = inject(EquivalenciaCacheService);
  private readonly emissionApi = inject(EmisionOrdenService);

  readonly emissionUi = EMISION_UI;
  readonly emissions = signal<ReadonlyMap<number, EstadoEmisionOrden>>(new Map());

  readonly ui = COMPRAS_UI.LIST;
  readonly common = COMPRAS_UI.COMMON;
  private readonly pendingUi = COMPRAS_UI.PENDING;
  readonly pageSize = PAGE_SIZE;
  readonly stateOptions = (Object.keys(ORDEN_ESTADO_LABELS) as EstadoOrdenCompra[])
    .map(value => ({ value, label: ORDEN_ESTADO_LABELS[value] }));

  readonly state = new FormControl<EstadoOrdenCompra | null>(null);
  readonly supplier = new FormControl<number | null>(null);
  readonly branch = new FormControl<number | null>(null);
  private readonly branches = signal<Sucursal[]>([]);
  readonly branchesFailed = signal(false);
  readonly branchOptions = computed(() => this.branches().map(b => ({
    id: b.id,
    label: b.activa ? b.nombre ?? b.codigo : this.common.INACTIVE_BRANCH(b.nombre ?? b.codigo),
  })));
  readonly showBranch = computed(() => this.branches().length > 1);
  // Without a filter the server lists the active branch, so the placeholder names it.
  readonly branchPlaceholder = computed(() =>
    this.branchOptions().find(option => option.id === this.session.branchId?.())?.label ?? this.ui.FILTER_BRANCH_ALL);
  // With one branch the column says nothing; if the branches failed, the names of the orders still do.
  readonly showBranchColumn = computed(() => this.showBranch() || this.branchesFailed());

  readonly canCreate = computed(() => this.session.can('compras.orden.crear'));
  readonly items = signal<OrdenCompraResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly numberFilter = signal(this.route.snapshot.queryParamMap.get('numero')?.trim() ?? '');
  private readonly filters = signal({
    state: null as EstadoOrdenCompra | null, supplier: null as number | null, branch: null as number | null,
  });
  private autoOpen = this.numberFilter() !== '';

  readonly hasFilters = computed(() =>
    Object.values(this.filters()).some(value => value !== null) || this.numberFilter() !== '');
  readonly rows = computed(() => this.items().map(order => ({ ...order, pending: this.pendingOf(order) })));

  private request?: Subscription;

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.supplier.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.branch.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.loadBranches();
    effect(() => {
      const products = [...this.balances.entries().values()].flatMap(s => s?.productoId != null ? [s.productoId] : []);
      untracked(() => this.units.ensure(products));
    });
    // A notice can point to another order while this list is already open.
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const number = params.get('numero')?.trim();
      if (!number || number === this.numberFilter()) return;
      this.numberFilter.set(number);
      this.autoOpen = true;
      this.reload();
    });
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  reload(): void {
    this.filters.set({ state: this.state.value, supplier: this.supplier.value, branch: this.branch.value });
    this.first.set(0);
    this.load();
  }

  clearFilters(): void {
    this.state.setValue(null, { emitEvent: false });
    this.supplier.setValue(null, { emitEvent: false });
    this.branch.setValue(null, { emitEvent: false });
    this.numberFilter.set('');
    this.autoOpen = false;
    void this.router.navigate([], { queryParams: { numero: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.reload();
  }

  loadBranches(): void {
    this.branchesFailed.set(false);
    this.scopeOptions.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.branches.set(list),
      error: () => this.branchesFailed.set(true),
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.request = this.fetchPage().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.balances.ensure(page.contenido.filter(o => o.saldoPendiente > 0).map(o => o.id));
        this.items.set(page.contenido);
        this.loadEmissions(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
        this.openSingleMatch(page.contenido);
      },
      error: (err: UiError) => {
        this.items.set([]);
        this.total.set(0);
        this.loadError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  // Only informative: without an answer the column stays empty.
  private loadEmissions(orders: readonly OrdenCompraResumen[]): void {
    const ids = orders.filter(o => o.estado !== 'BORRADOR' && o.estado !== 'PENDIENTE_APROBACION').map(o => o.id).slice(0, 100);
    if (!ids.length) return;
    this.emissionApi.estados(ids).pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef)).subscribe(states =>
      this.emissions.set(new Map(states.map(s => [s.ordenId, s]))));
  }

  // The API has no number filter, so a scanned number is matched on the client over the filtered pages.
  private fetchPage(): Observable<ComprasPagina<OrdenCompraResumen>> {
    const base = { estado: this.state.value, proveedorId: this.supplier.value, sucursalId: this.branch.value };
    const wanted = this.numberFilter().toLowerCase();
    if (!wanted) {
      return this.ordenes.listar({ ...base, pagina: Math.floor(this.first() / PAGE_SIZE), tamano: PAGE_SIZE });
    }
    return this.ordenes.listar({ ...base, pagina: 0, tamano: SCAN_PAGE_SIZE }).pipe(
      expand(page => page.pagina + 1 < SCAN_MAX_PAGES && (page.pagina + 1) * SCAN_PAGE_SIZE < page.total
        ? this.ordenes.listar({ ...base, pagina: page.pagina + 1, tamano: SCAN_PAGE_SIZE })
        : of()),
      reduce((all, page) => all.concat(page.contenido), [] as OrdenCompraResumen[]),
      map(all => all.filter(o => o.numero.toLowerCase().includes(wanted))),
      map(found => ({ contenido: found, pagina: 0, tamano: found.length, total: found.length })),
    );
  }

  // Null while the lines of the order are loading.
  private pendingOf(order: OrdenCompraResumen): string | null {
    if (order.saldoPendiente <= 0) return this.pendingUi.NONE;
    const state = this.balances.state(order.id);
    if (state.status === 'loading') return null;
    if (state.status !== 'ready') return this.pendingUi.UNAVAILABLE;
    const { productoId } = state.value;
    return pendingText(state.value, productoId === null ? null : this.units.baseName(productoId));
  }

  private openSingleMatch(found: OrdenCompraResumen[]): void {
    if (!this.autoOpen) { return; }
    this.autoOpen = false;
    const exact = found.filter(o => o.numero.toLowerCase() === this.numberFilter().toLowerCase());
    // Replaces the ?numero= entry: going back to it would open the order again.
    if (exact.length === 1) { void this.router.navigate(['/compras/ordenes', exact[0].id], { replaceUrl: true }); }
  }

  create(): void { void this.router.navigate(['/compras/ordenes/nueva']); }
  open(id: number, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/compras/ordenes', id]);
  }
}
