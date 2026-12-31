import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Subject, catchError, filter, of, switchMap, tap } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { MultiSelectModule } from 'primeng/multiselect';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { DestinationLocationComponent } from '../movimientos/destination-location.component';
import { kardexRange } from './kardex-range';
import { AUTHOR_UI, INVENTARIO_UI, MOVEMENT_UI, UI_MESSAGES } from '@core/constants';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { DocumentRefComponent } from '@shared/components/document-ref/document-ref.component';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { KardexService, SessionService, UnidadService, WarehouseCacheService } from '@core/services';
import { formatAmount, formatUnitCost } from '@core/utils/format-money';
import { OperacionResponse, PaginaResponse } from '@core/models';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { injectSeesCosts } from '@core/utils/inject-sees-costs';

type KardexTagSeverity = 'success' | 'danger' | 'info';

type KardexRow = OperacionResponse & {
  cantidadSeverity: KardexTagSeverity;
  tipoLabel: string;
  cantidadLabel: string;
  precioUnitarioLabel: string;
  numeroLoteLabel: string;
  unitLabel: string;
  costLabel: string;
  amountLabel: string;
};

const PAGE_SIZE = 20;

@Component({
  selector: 'app-kardex-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DayTimePipe, LoadErrorComponent, UsuarioNombreComponent, MultiSelectModule, DatePickerModule, SelectModule, TerceroPickerComponent, DestinationLocationComponent, ButtonModule, ScanInputDirective, ProductoPickerComponent, ProductoLabelComponent, LocationLabelComponent, DocumentRefComponent, DatePipe, ReactiveFormsModule, TableModule, TagModule, InputTextModule, MessageModule],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>
    <section class="surface-panel">

      <div class="page-toolbar">
        @if (catalogReadable) {
          <div class="filter-product">
            <app-producto-picker [formControl]="productoControl" />
          </div>
        }
        <input pInputText [placeholder]="ui.BARCODE_PLACEHOLDER" [formControl]="codigoBarrasControl" [attr.aria-label]="ui.BARCODE_ARIA"
          scanInput (scanned)="scanBarcode($event)" (keyup.enter)="search()" />
        <p-select [formControl]="bodegaControl" [options]="warehouses.bodegaOptions()" optionLabel="label" optionValue="id"
          [filter]="true" filterBy="label" [showClear]="true" [placeholder]="ui.FILTER_BODEGA" [ariaLabel]="ui.FILTER_BODEGA"
          (onChange)="onBodega()" />
        <app-destination-location class="filter-location" inputId="kardex-location" [control]="ubicacionControl"
          [bodegaId]="bodegaId()" [label]="ui.FILTER_LOCATION" [placeholder]="ui.FILTER_LOCATION"
          [needsWarehouse]="ui.FILTER_LOCATION" [hint]="false" (changed)="cargar()" />
        <p-multiselect [formControl]="tipoControl" [options]="typeOptions" optionLabel="label" optionValue="value" [filter]="true" display="chip" [maxSelectedLabels]="2"
          filterBy="label" [showClear]="true" [placeholder]="ui.FILTER_TYPE" [ariaLabel]="ui.FILTER_TYPE" (onChange)="cargar()" />
        <p-datepicker [formControl]="desdeControl" dateFormat="dd/mm/yy" [showClear]="true" [showIcon]="true" appendTo="body"
          [placeholder]="ui.FILTER_FROM" [ariaLabel]="ui.FILTER_FROM" (onSelect)="cargar()" (onClear)="cargar()" />
        <p-datepicker [formControl]="hastaControl" dateFormat="dd/mm/yy" [showClear]="true" [showIcon]="true" appendTo="body"
          [placeholder]="ui.FILTER_TO" [ariaLabel]="ui.FILTER_TO" (onSelect)="cargar()" (onClear)="cargar()" />
        <input pInputText [placeholder]="ui.FILTER_LOT" [formControl]="loteControl" [attr.aria-label]="ui.FILTER_LOT"
          (keyup.enter)="cargar()" />
        @if (catalogReadable) {
          <div class="filter-product">
            <app-tercero-picker [formControl]="proveedorControl" partyRole="PROVEEDOR" [placeholder]="ui.FILTER_SUPPLIER" />
          </div>
        }
        <p-button type="button" [label]="ui.CLEAR_FILTERS" [text]="true" size="small" (onClick)="clearFilters()" />
      </div>

      @if (dateError()) {
        <p-message severity="warn" [text]="ui.DATE_ORDER" />
      }
      @if (containerId() !== null) {
        <div class="focus" role="status">
          <span>{{ moveUi.KARDEX_OF_CONTAINER(codigoBarrasControl.value) }}</span>
          <p-button type="button" [label]="focusUi.SHOW_ALL" [text]="true" size="small" (onClick)="showAll()" />
        </div>
      }

      @if (error()) {
        <app-load-error [message]="error()!" (retry)="cargar(currentPage())" />
      } @else {
      <p-table
        [value]="rows()"
        [loading]="cargando()"
        [paginator]="true"
        [rows]="pageSize"
        [first]="currentPage() * pageSize"
        [totalRecords]="datos().totalElementos"
        [lazy]="true"
        (onLazyLoad)="onPageChange($event)"
        [showCurrentPageReport]="true"
        currentPageReportTemplate="{first} - {last} de {totalRecords}"
        [rowHover]="true"
        styleClass="p-datatable-sm"
        [tableStyle]="{ 'min-width': '98rem' }"
      >
          <ng-template pTemplate="header">
            <tr>
              <th>{{ ui.COLUMNS.DATE }}</th>
              <th>{{ ui.COLUMNS.TYPE }}</th>
              <th>{{ ui.COLUMNS.BARCODE }}</th>
              <th>{{ ui.COLUMNS.PRODUCT }}</th>
              <th>{{ ui.COLUMNS.LOCATION }}</th>
              <th style="text-align:right">{{ ui.COLUMNS.QUANTITY }}</th>
              <th>{{ ui.COLUMNS.UNIT }}</th>
              @if (seesCosts()) { <th style="text-align:right">{{ ui.COLUMNS.PRICE }}</th> }
              @if (seesCosts()) { <th style="text-align:right">{{ ui.COLUMNS.COST }}</th> }
              @if (seesCosts()) { <th style="text-align:right">{{ ui.COLUMNS.AMOUNT }}</th> }
              <th>{{ ui.COLUMNS.LOT }}</th>
              <th>{{ ui.COLUMNS.EXPIRY }}</th>
              <th>{{ ui.COLUMNS.REFERENCE }}</th>
              <th>{{ authorUi.DONE_BY }}</th>
              <th>{{ ui.COLUMNS.COMMENTS }}</th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-op>
            <tr>
              <td>{{ op.fechaOperacion | appDayTime }}</td>
              <td><p-tag [value]="op.tipoLabel" [severity]="op.cantidadSeverity" /></td>
              <td><code>{{ op.codigoBarras }}</code></td>
              <td><app-producto-label [id]="op.productoId" /></td>
              <td><app-location-label [bodegaId]="op.bodegaId" [ubicacionId]="op.ubicacionId" [route]="op.ubicacionRuta" [compact]="true" /></td>
              <td style="text-align:right;font-weight:600" [class.positive]="op.cantidad > 0" [class.negative]="op.cantidad < 0">
                {{ op.cantidadLabel }}
              </td>
              <td>{{ op.unitLabel }}</td>
              @if (seesCosts()) { <td style="text-align:right">{{ op.precioUnitarioLabel }}</td> }
              @if (seesCosts()) { <td style="text-align:right">{{ op.costLabel }}</td> }
              @if (seesCosts()) { <td style="text-align:right">{{ op.amountLabel }}</td> }
              <td>{{ op.numeroLoteLabel }}</td>
              <td>{{ op.fechaVencimiento ? (op.fechaVencimiento | date: 'dd/MM/yyyy') : emptyValue }}</td>
              <td><app-document-ref [type]="op.tipoReferencia" [id]="op.referenciaId" [number]="op.numeroDocumento" /></td>
              <td><app-usuario-nombre [id]="op.creadoPor" /></td>
              <td class="comments">{{ op.comentarios || emptyValue }}</td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="15" class="empty-msg">{{ filtered() ? ui.EMPTY_FILTERED : ui.EMPTY }}</td></tr>
          </ng-template>
      </p-table>
      }
    </section>
  `,
  styles: [`
    .focus { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 0.75rem; }
    .filter-product { min-width: 16rem; flex: 1 1 16rem; max-width: 24rem; }
    .filter-location { min-width: min(16rem, 100%); }
    .comments { max-width: 18rem; font-size: 0.85rem; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .positive { color: var(--p-green-500); }
    .negative { color: var(--p-red-500); }
  `]
})
export class KardexPageComponent implements OnInit {
  readonly seesCosts = injectSeesCosts();
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly kardexService = inject(KardexService);
  private readonly units = inject(UnidadService);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly ui = INVENTARIO_UI.KARDEX;
  readonly moveUi = MOVEMENT_UI;
  readonly focusUi = INVENTARIO_UI.FOCUS;
  readonly containerId = signal<number | null>(null);
  readonly pageSize = PAGE_SIZE;
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly catalogReadable = inject(SessionService).can('catalogo.producto.consultar');
  private readonly requests = new Subject<number>();
  readonly productoControl = new FormControl<number | null>(null);
  readonly warehouses = inject(WarehouseCacheService);
  readonly typeOptions = Object.entries(INVENTARIO_UI.KARDEX.TYPE_LABELS).map(([value, label]) => ({ value, label }));
  readonly bodegaControl = new FormControl<number | null>(null);
  readonly ubicacionControl = new FormControl<number | null>(null);
  readonly tipoControl = new FormControl<string[] | null>(null);
  readonly desdeControl = new FormControl<Date | null>(null);
  readonly hastaControl = new FormControl<Date | null>(null);
  readonly loteControl = new FormControl('', { nonNullable: true });
  readonly proveedorControl = new FormControl<number | null>(null);
  readonly bodegaId = signal<number | null>(null);
  readonly filtered = signal(false);
  readonly dateError = signal(false);
  private readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());
  readonly datos = signal<PaginaResponse<OperacionResponse>>({
    contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly rows = computed<KardexRow[]>(() =>
    this.datos().contenido.map(item => ({
      ...item,
      tipoLabel: this.ui.TYPE_LABELS[item.tipoOperacionCodigo] ?? item.tipoOperacionCodigo,
      cantidadSeverity: item.cantidad > 0 ? 'success' : item.cantidad < 0 ? 'danger' : 'info',
      cantidadLabel: `${item.cantidad > 0 ? '+' : ''}${item.cantidad}`,
      precioUnitarioLabel: item.precioUnitario == null ? this.emptyValue : formatAmount(item.precioUnitario),
      numeroLoteLabel: item.numeroLote || this.emptyValue,
      unitLabel: this.unitNames().get(item.unidadId) ?? this.emptyValue,
      costLabel: item.costoUnitario == null ? this.emptyValue : formatUnitCost(item.costoUnitario),
      amountLabel: item.importeCosto == null ? this.emptyValue : formatAmount(item.importeCosto),
    }))
  );
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);
  readonly codigoBarrasControl = new FormControl('', { nonNullable: true });

  constructor() {
    this.requests.pipe(
      filter(() => {
        const { desde, hasta } = this.period();
        this.dateError.set(!!desde && !!hasta && desde > hasta);
        return !this.dateError();
      }),
      tap(page => {
        this.filtered.set(this.hasFilters());
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.kardexService.consultar({
        contenedorId: this.containerId() ?? undefined,
        codigoBarras: this.containerId() === null ? this.codigoBarrasControl.value.trim() || undefined : undefined,
        productoId: this.productoControl.value ?? undefined,
        bodegaId: this.bodegaControl.value ?? undefined,
        ubicacionId: this.ubicacionControl.value ?? undefined,
        tipoOperacion: this.tipoControl.value?.length ? this.tipoControl.value : undefined,
        proveedorId: this.proveedorControl.value ?? undefined,
        numeroLote: this.loteControl.value.trim() || undefined,
        ...kardexRange(this.desdeControl.value, this.hastaControl.value),
        pagina,
        tamanio: PAGE_SIZE,
      }).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_KARDEX));
        return of(null);
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(data => {
      if (data) this.datos.set(data);
      this.cargando.set(false);
    });
  }

  ngOnInit(): void {
    this.warehouses.loadBodegas();
    this.units.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.unitNames.set(new Map(list.map(u => [u.id, u.nombre]))),
      // Only the unit column stays empty.
      error: () => undefined,
    });
    this.proveedorControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cargar());
    this.productoControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.search());
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const container = Number(params.get('contenedorId'));
      this.containerId.set(Number.isInteger(container) && container > 0 ? container : null);
      this.codigoBarrasControl.setValue(params.get('codigoBarras') ?? '');
      this.productoControl.setValue(positiveId(params.get('productoId')), { emitEvent: false });
      this.bodegaControl.setValue(positiveId(params.get('bodegaId')));
      this.bodegaId.set(this.bodegaControl.value);
      this.cargar();
    });
  }

  onBodega(): void {
    this.bodegaId.set(this.bodegaControl.value);
    this.ubicacionControl.setValue(null);
    this.cargar();
  }

  clearFilters(): void {
    for (const control of [this.bodegaControl, this.ubicacionControl, this.tipoControl, this.desdeControl, this.hastaControl]) {
      control.setValue(null);
    }
    this.loteControl.setValue('');
    this.bodegaId.set(null);
    this.productoControl.setValue(null, { emitEvent: false });
    this.proveedorControl.setValue(null, { emitEvent: false });
    this.codigoBarrasControl.setValue('');
    this.containerId.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
    this.cargar();
  }

  // Typing or scanning another code leaves the container the link asked for.
  search(): void {
    this.containerId.set(null);
    this.cargar();
  }

  scanBarcode(code: string): void {
    this.codigoBarrasControl.setValue(code.trim());
    this.search();
  }

  showAll(): void {
    this.codigoBarrasControl.setValue('');
    this.containerId.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  private period(): { desde: Date | null; hasta: Date | null } {
    return { desde: this.desdeControl.value, hasta: this.hastaControl.value };
  }

  private hasFilters(): boolean {
    return this.containerId() !== null || !!this.codigoBarrasControl.value.trim() || !!this.loteControl.value.trim()
      || [this.productoControl, this.bodegaControl, this.ubicacionControl, this.tipoControl, this.desdeControl, this.hastaControl,
        this.proveedorControl].some(c => c.value !== null);
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }
}

function positiveId(value: string | null): number | null {
  const parsed = Number(value);
  return value && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
