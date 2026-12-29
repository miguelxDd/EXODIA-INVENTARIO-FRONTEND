import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MenuItem, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Menu, MenuModule } from 'primeng/menu';
import { ToastModule } from 'primeng/toast';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { DestinationLocationComponent } from '../movimientos/destination-location.component';
import { StockByProductComponent } from './stock-by-product.component';
import { Subject, catchError, map, of, switchMap, tap } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { MultiSelectModule } from 'primeng/multiselect';
import { MessageModule } from 'primeng/message';
import { ButtonModule } from 'primeng/button';
import { INVENTARIO_UI, MOVEMENT_UI, SYMBOLOGY_OPTIONS, UI_MESSAGES, RESERVATIONS_UI, CONVERSION_UI } from '@core/constants';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { codedErrorMessage, inventarioErrorMessage } from '@core/utils/inventario-errors';
import { downloadBlob } from '@shared/utils/download-blob';
import { BulkMoveDialogComponent } from '../movimientos/bulk-move-dialog.component';
import { MoveContainerDialogComponent } from '../movimientos/move-container-dialog.component';
import { ConvertContainerDialogComponent } from '../movimientos/convert-container-dialog.component';
import { isMovable } from '../movimientos/movement-rules';
import { StockService, EtiquetaService, MovimientoService, SessionService, UnidadService, WarehouseCacheService } from '@core/services';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { ContenedorStockResponse, LabelSource, LabelSymbology, PaginaResponse, TotalStockResponse } from '@core/models';
import { formatQuantity } from '@core/utils/format-quantity';
import { formatDay } from '@core/utils/format-date';
import { formatAmount } from '@core/utils/format-money';
import { InventorySettingsService } from '@core/services/inventory-settings.service';
import { expiringPage } from './expiring-stock';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { injectSeesCosts } from '@core/utils/inject-sees-costs';
import type { AccionCodigo } from '@core/constants/acciones.generated';

type TagSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

type StockRow = ContenedorStockResponse & {
  estadoSeverity: TagSeverity;
  estadoLabel: string;
  numeroLoteLabel: string;
  fechaVencimientoLabel: string;
  cantidadReservadaLabel: number;
  cantidadDisponibleLabel: number;
  unitLabel: string;
  priceLabel: string;
  valueLabel: string;
};

const PAGE_SIZE = 20;
const LABEL_LIMIT = 500;

@Component({
  selector: 'app-stock-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [RequiereDirective, LoadErrorComponent, ConvertContainerDialogComponent, SelectButtonModule, TerceroPickerComponent, TerceroLabelComponent, DestinationLocationComponent, StockByProductComponent, BulkMoveDialogComponent, MoveContainerDialogComponent, ConfirmDialogModule, MenuModule, ToastModule, ScanInputDirective, ProductoPickerComponent, ProductoLabelComponent, LocationLabelComponent, ReactiveFormsModule, TableModule, TagModule, InputTextModule, SelectModule, MultiSelectModule, MessageModule, ButtonModule, TooltipModule, LabelPreviewDialogComponent],
  templateUrl: './stock-page.component.html',
  styleUrl: './stock-page.component.scss',
})
export class StockPageComponent implements OnInit {
  readonly seesCosts = injectSeesCosts();
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly stockService = inject(StockService);
  readonly warehouses = inject(WarehouseCacheService);
  private readonly estadoSeverityMap: Record<string, TagSeverity> = {
    DISPONIBLE: 'success',
    RESERVADO: 'info',
    EN_TRANSITO: 'warn',
    CUARENTENA: 'danger',
    BLOQUEADO: 'danger',
    AGOTADO: 'secondary',
  };

  private readonly etiquetas = inject(EtiquetaService);
  private readonly movements = inject(MovimientoService);
  private readonly units = inject(UnidadService);
  private readonly router = inject(Router);
  private readonly confirmation = inject(ConfirmationService);
  private readonly toasts = inject(MessageService);

  private readonly settings = inject(InventorySettingsService);

  readonly expiring = signal(false);
  // 90 is the server default until the company setting arrives.
  readonly alertDays = signal(90);
  readonly moveUi = MOVEMENT_UI;
  readonly symbologies = SYMBOLOGY_OPTIONS;
  readonly selection = signal<StockRow[]>([]);
  readonly rowActions = signal<MenuItem[]>([]);
  readonly converting = signal<ContenedorStockResponse | null>(null);
  // `null` row: the container is chosen with the reader inside the dialog.
  readonly moving = signal<{ row: ContenedorStockResponse | null } | null>(null);
  readonly bulkRows = signal<ContenedorStockResponse[] | null>(null);
  readonly labelling = signal(false);
  readonly symbology = new FormControl<LabelSymbology>('CODE_128', { nonNullable: true });

  readonly ui = INVENTARIO_UI.STOCK;
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly labelUi = INVENTARIO_UI.LABELS;
  readonly labelVisible = signal(false);
  readonly labelTitle = signal('');
  readonly labelSource = signal<LabelSource | null>(null);
  readonly pageSize = PAGE_SIZE;
  readonly views = [
    { value: 'containers', label: INVENTARIO_UI.STOCK.VIEW_CONTAINERS },
    { value: 'products', label: INVENTARIO_UI.STOCK.VIEW_PRODUCTS },
  ];
  readonly viewControl = new FormControl<'containers' | 'products'>('containers', { nonNullable: true });
  readonly view = toSignal(this.viewControl.valueChanges, { initialValue: this.viewControl.value });
  readonly ubicacionControl = new FormControl<number | null>(null);
  readonly loteControl = new FormControl('', { nonNullable: true });
  readonly proveedorControl = new FormControl<number | null>(null);
  readonly bodegaIds = signal<readonly number[]>([]);
  readonly productIds = signal<readonly number[]>([]);
  // The location filter only makes sense inside one warehouse.
  readonly bodegaId = computed(() => (this.bodegaIds().length === 1 ? this.bodegaIds()[0] : null));
  readonly unitNames = signal<ReadonlyMap<number, string>>(new Map());
  private readonly total = signal<TotalStockResponse | null>(null);
  readonly totalFailed = signal(false);
  readonly totalLabel = computed(() => {
    const total = this.total();
    if (!total) return total;
    const contenedores = formatQuantity(total.contenedores);
    return total.valorTotal == null
      ? this.ui.TOTAL_WITHOUT_VALUE(contenedores)
      : this.ui.TOTAL(contenedores, formatAmount(total.valorTotal));
  });
  private readonly totals = new Subject<void>();
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly datos = signal<PaginaResponse<ContenedorStockResponse>>({
    contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly rows = computed<StockRow[]>(() =>
    this.datos().contenido.map(item => ({
      ...item,
      estadoSeverity: this.estadoSeverityMap[item.estadoCodigo] ?? 'secondary',
      estadoLabel: this.ui.STATE_LABELS[item.estadoCodigo] ?? item.estadoCodigo,
      numeroLoteLabel: item.numeroLote || this.emptyValue,
      fechaVencimientoLabel: item.fechaVencimiento ? formatDay(item.fechaVencimiento) : this.emptyValue,
      cantidadReservadaLabel: item.cantidadReservada ?? 0,
      cantidadDisponibleLabel: item.cantidadDisponible ?? 0,
      unitLabel: this.unitNames().get(item.unidadId) ?? this.emptyValue,
      priceLabel: item.precioUnitario == null ? this.emptyValue : formatAmount(item.precioUnitario),
      valueLabel: item.valor == null ? this.emptyValue : formatAmount(item.valor),
    }))
  );
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);

  private readonly session = inject(SessionService);
  readonly catalogReadable = this.session.can('catalogo.producto.consultar');
  private readonly requests = new Subject<number>();
  readonly productoControl = new FormControl<number | null>(null);
  readonly bodegaControl = new FormControl<number[]>([], { nonNullable: true });
  readonly codigoBarrasControl = new FormControl('', { nonNullable: true });

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.page(pagina).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_STOCK));
        return of(null);
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(data => {
      if (data) {
        this.datos.set(data);
      }
      this.cargando.set(false);
    });
    this.totals.pipe(
      switchMap(() => this.stockService.totalConsolidado(this.filters()).pipe(catchError(() => {
        this.totalFailed.set(true);
        return of(null);
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(total => this.total.set(total));
  }

  ngOnInit(): void {
    // The picker only adds: the chosen products are listed under the filters.
    this.productoControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      if (id == null) return;
      this.productoControl.setValue(null, { emitEvent: false });
      if (!this.productIds().includes(id)) {
        this.productIds.update(ids => [...ids, id]);
        this.filter();
      }
    });
    this.warehouses.loadBodegas();
    this.settings.settings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => this.alertDays.set(settings.diasAlertaVencimiento),
      // The filter keeps the server default.
      error: () => undefined,
    });
    this.proveedorControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.filter());
    this.units.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.unitNames.set(new Map(list.map(u => [u.id, u.nombre]))),
      // Only the unit column stays empty.
      error: () => undefined,
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.productIds.set(this.numberParams(params.getAll('productoId')));
      this.bodegaControl.setValue(this.numberParams(params.getAll('bodegaId')), { emitEvent: false });
      this.codigoBarrasControl.setValue(params.get('codigoBarras') ?? '', { emitEvent: false });
      this.filter();
    });
  }

  openLabel(item: ContenedorStockResponse): void {
    this.labelTitle.set(this.labelUi.CONTAINER_TITLE(item.codigoBarras));
    this.labelSource.set(this.etiquetas.contenedor(item.contenedorId, `contenedor-${item.codigoBarras}`, item.productoId));
    this.labelVisible.set(true);
  }

  scanBarcode(code: string): void {
    this.codigoBarrasControl.setValue(code.trim());
    this.filter();
  }

  removeProduct(id: number): void {
    this.productIds.update(ids => ids.filter(chosen => chosen !== id));
    this.filter();
  }

  private numberParams(values: string[]): number[] {
    return values.map(Number).filter(id => Number.isInteger(id) && id > 0);
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  /** A new filter shows other rows, so what was selected no longer applies. */
  filter(): void {
    const previous = this.bodegaId();
    this.bodegaIds.set(this.bodegaControl.value ?? []);
    if (previous !== this.bodegaId()) this.ubicacionControl.setValue(null);
    this.selection.set([]);
    this.cargar();
    this.loadTotal();
  }

  openActions(event: Event, menu: Menu, row: ContenedorStockResponse): void {
    const blocked = isMovable(row) ? undefined
      : (row.cantidadReservada ?? 0) > 0 ? MOVEMENT_UI.BLOCKED_RESERVED : MOVEMENT_UI.BLOCKED_STATE;
    const move: MenuItem = row.estadoCodigo === 'EN_STANDBY'
      ? { label: MOVEMENT_UI.FROM_STANDBY, icon: 'pi pi-play', command: () => this.moving.set({ row }) }
      : { label: MOVEMENT_UI.MOVE, icon: 'pi pi-arrow-right-arrow-left', command: () => this.moving.set({ row }) };
    const can = (accion: AccionCodigo) => this.session.can(accion);
    this.rowActions.set([
      ...(can('inventario.movimiento.ejecutar') ? [{ ...move, disabled: !!blocked, title: blocked }] : []),
      ...(row.estadoCodigo === 'DISPONIBLE' && can('inventario.movimiento.ejecutar')
        ? [{ label: MOVEMENT_UI.TO_STANDBY, icon: 'pi pi-pause', disabled: !!blocked, title: blocked, command: () => this.sendToStandby(row) }]
        : []),
      ...((row.cantidadReservada ?? 0) > 0 && can('inventario.reserva.consultar')
        ? [{ label: RESERVATIONS_UI.VIEW_FROM_STOCK, icon: 'pi pi-lock', command: () => this.openReservations(row) }]
        : []),
      ...(this.catalogReadable && can('inventario.conversion.ejecutar')
        ? [{ label: CONVERSION_UI.ACTION, icon: 'pi pi-clone', disabled: !!blocked, title: blocked,
          command: () => this.converting.set(row) }]
        : []),
      ...(can('inventario.kardex.consultar') ? [{ label: MOVEMENT_UI.KARDEX, icon: 'pi pi-list', command: () => this.openKardex(row) }] : []),
      ...(can('inventario.etiqueta.imprimir') ? [{ label: this.labelUi.ACTION, icon: 'pi pi-tag', command: () => this.openLabel(row) }] : []),
    ]);
    menu.toggle(event);
  }

  onConverted(message: string): void {
    this.converting.set(null);
    this.done(message);
  }

  onMoved(code: string): void {
    this.moving.set(null);
    this.done(MOVEMENT_UI.MOVED(code));
  }

  onBulkMoved(total: number): void {
    this.bulkRows.set(null);
    this.done(MOVEMENT_UI.BULK_DONE(total));
  }

  downloadLabels(): void {
    const ids = this.selection().map(r => r.contenedorId);
    if (!ids.length || this.labelling()) return;
    if (ids.length > LABEL_LIMIT) {
      this.toasts.add({ severity: 'warn', summary: MOVEMENT_UI.LABELS_LIMIT });
      return;
    }
    this.labelling.set(true);
    this.etiquetas.batchZpl({ contenedorIds: ids, simbologia: this.symbology.value })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          this.labelling.set(false);
          downloadBlob(blob, `etiquetas-contenedores-${ids.length}.zpl`);
          this.toasts.add({ severity: 'success', summary: MOVEMENT_UI.LABELS_DONE(ids.length) });
        },
        error: (err: unknown) => {
          this.labelling.set(false);
          this.toasts.add({ severity: 'error', summary: codedErrorMessage(err, MOVEMENT_UI.LABELS_ERROR) });
        },
      });
  }

  private sendToStandby(row: ContenedorStockResponse): void {
    this.confirmation.confirm({
      header: MOVEMENT_UI.STANDBY_HEADER,
      message: MOVEMENT_UI.STANDBY_CONFIRM(row.codigoBarras),
      acceptLabel: MOVEMENT_UI.YES,
      rejectLabel: MOVEMENT_UI.NO,
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.movements.enviarAStandby(row.contenedorId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.done(MOVEMENT_UI.STANDBY_DONE(row.codigoBarras)),
        error: (err: unknown) => this.toasts.add({
          severity: 'error', life: 10_000, summary: codedErrorMessage(err, MOVEMENT_UI.STANDBY_ERROR),
        }),
      }),
    });
  }

  private openReservations(row: ContenedorStockResponse): void {
    void this.router.navigate(['/inventario', 'reservas'], { queryParams: { contenedorId: row.contenedorId } });
  }

  private openKardex(row: ContenedorStockResponse): void {
    void this.router.navigate(['/inventario', 'kardex'], {
      queryParams: { contenedorId: row.contenedorId, codigoBarras: row.codigoBarras },
    });
  }

  private done(message: string): void {
    this.toasts.add({ severity: 'success', summary: message });
    this.selection.set([]);
    this.cargar(this.currentPage());
    this.loadTotal();
  }

  private loadTotal(): void {
    this.total.set(null);
    this.totalFailed.set(false);
    // The totals query knows nothing about expiry.
    if (!this.expiring()) this.totals.next();
  }

  private filters() {
    return {
      bodegaIds: this.bodegaIds().length ? this.bodegaIds() : undefined,
      productoIds: this.productIds().length ? this.productIds() : undefined,
      codigoBarras: this.codigoBarrasControl.value.trim() || undefined,
      ubicacionId: this.ubicacionControl.value ?? undefined,
      numeroLote: this.loteControl.value.trim() || undefined,
      proveedorId: this.proveedorControl.value ?? undefined,
    };
  }

  private page(pagina: number) {
    const filters = this.filters();
    return this.expiring()
      ? this.stockService.proximosAVencer(this.bodegaId() ?? undefined).pipe(map(list => expiringPage(list, filters, pagina, PAGE_SIZE)))
      : this.stockService.stockConsolidado({ ...filters, pagina, tamanio: PAGE_SIZE });
  }

  toggleExpiring(): void {
    this.expiring.update(value => !value);
    this.filter();
  }

  retry(): void {
    this.cargar(this.currentPage());
    this.loadTotal();
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }
}
