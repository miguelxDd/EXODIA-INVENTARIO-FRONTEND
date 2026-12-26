import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { MessageModule } from 'primeng/message';
import { ButtonModule } from 'primeng/button';
import { INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { StockService, BodegaService, EtiquetaService, SessionService, WarehouseCacheService } from '@core/services';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { ContenedorStockResponse, BodegaResponse, LabelSource, PaginaResponse } from '@core/models';

type TagSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

type StockRow = ContenedorStockResponse & {
  estadoSeverity: TagSeverity;
  estadoLabel: string;
  bodegaLabel: string;
  ubicacionLabel: string;
  numeroLoteLabel: string;
  fechaVencimientoLabel: string;
  cantidadReservadaLabel: number;
  cantidadDisponibleLabel: number;
};

const PAGE_SIZE = 20;

@Component({
  selector: 'app-stock-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScanInputDirective, ProductoPickerComponent, ProductoLabelComponent, ReactiveFormsModule, TableModule, TagModule, InputTextModule, SelectModule, MessageModule, ButtonModule, TooltipModule, LabelPreviewDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    <div class="filters">
      <p-select
        [options]="bodegas()"
        [formControl]="bodegaControl"
        optionLabel="nombre"
        optionValue="id"
        [placeholder]="ui.FILTER_BODEGA"
        [showClear]="true"
        [ariaLabel]="ui.FILTER_BODEGA"
        (onChange)="cargar()"
      />
      @if (catalogReadable) {
        <div class="filter-product">
          <app-producto-picker [formControl]="productoControl" />
        </div>
      }
      <input
        pInputText
        [placeholder]="ui.BARCODE_PLACEHOLDER"
        [formControl]="codigoBarrasControl"
        [attr.aria-label]="ui.BARCODE_ARIA"
        scanInput
        (scanned)="scanBarcode($event)"
        (keyup.enter)="cargar()"
      />
    </div>

    @if (error()) {
      <p-message severity="error" [text]="error()!" />
    }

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
    >
        <ng-template pTemplate="header">
          <tr>
            <th>{{ ui.COLUMNS.BARCODE }}</th>
            <th>{{ ui.COLUMNS.PRODUCT }}</th>
            <th>{{ ui.COLUMNS.BODEGA }}</th>
            <th>{{ ui.COLUMNS.LOCATION }}</th>
            <th>{{ ui.COLUMNS.LOT }}</th>
            <th>{{ ui.COLUMNS.EXPIRY }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th style="text-align:right">{{ ui.COLUMNS.STOCK }}</th>
            <th style="text-align:right">{{ ui.COLUMNS.RESERVED }}</th>
            <th style="text-align:right">{{ ui.COLUMNS.AVAILABLE }}</th>
            <th style="width:3.5rem"></th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-item>
          <tr>
            <td><code>{{ item.codigoBarras }}</code></td>
            <td><app-producto-label [id]="item.productoId" /></td>
            <td>{{ item.bodegaLabel }}</td>
            <td>{{ item.ubicacionLabel }}</td>
            <td>{{ item.numeroLoteLabel }}</td>
            <td>{{ item.fechaVencimientoLabel }}</td>
            <td><p-tag [value]="item.estadoLabel" [severity]="item.estadoSeverity" /></td>
            <td style="text-align:right;font-weight:600">{{ item.stockCantidad }}</td>
            <td style="text-align:right">{{ item.cantidadReservadaLabel }}</td>
            <td style="text-align:right">{{ item.cantidadDisponibleLabel }}</td>
            <td>
              <p-button type="button" icon="pi pi-tag" [text]="true" [rounded]="true" severity="secondary" size="small"
                [ariaLabel]="labelUi.ACTION + ' ' + item.codigoBarras" [pTooltip]="labelUi.ACTION" (onClick)="openLabel(item)" />
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="11" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
    </p-table>

    <app-label-preview-dialog [(visible)]="labelVisible" [title]="labelTitle()" [source]="labelSource()" />
  `,
  styles: [`
    .filter-product { min-width: 16rem; flex: 1 1 16rem; max-width: 24rem; }
    .filters { display: flex; gap: 0.75rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
  `]
})
export class StockPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly stockService = inject(StockService);
  private readonly bodegaService = inject(BodegaService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly estadoSeverityMap: Record<string, TagSeverity> = {
    DISPONIBLE: 'success',
    RESERVADO: 'info',
    EN_TRANSITO: 'warn',
    CUARENTENA: 'danger',
    BLOQUEADO: 'danger',
    AGOTADO: 'secondary',
  };

  private readonly etiquetas = inject(EtiquetaService);

  readonly ui = INVENTARIO_UI.STOCK;
  readonly labelUi = INVENTARIO_UI.LABELS;
  readonly labelVisible = signal(false);
  readonly labelTitle = signal('');
  readonly labelSource = signal<LabelSource | null>(null);
  readonly pageSize = PAGE_SIZE;
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly bodegaNames = computed(() => new Map(this.bodegas().map(b => [b.id, `${b.codigo} · ${b.nombre}`])));
  readonly datos = signal<PaginaResponse<ContenedorStockResponse>>({
    contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly rows = computed<StockRow[]>(() =>
    this.datos().contenido.map(item => ({
      ...item,
      estadoSeverity: this.estadoSeverityMap[item.estadoCodigo] ?? 'secondary',
      estadoLabel: this.ui.STATE_LABELS[item.estadoCodigo] ?? item.estadoCodigo,
      bodegaLabel: this.bodegaNames().get(item.bodegaId) ?? `#${item.bodegaId}`,
      ubicacionLabel: this.warehouses.locationLabel(item.ubicacionId),
      numeroLoteLabel: item.numeroLote || this.emptyValue,
      fechaVencimientoLabel: item.fechaVencimiento || this.emptyValue,
      cantidadReservadaLabel: item.cantidadReservada ?? 0,
      cantidadDisponibleLabel: item.cantidadDisponible ?? 0,
    }))
  );
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);

  readonly catalogReadable = inject(SessionService).canReadCatalog();
  private readonly requests = new Subject<number>();
  readonly productoControl = new FormControl<number | null>(null);
  readonly bodegaControl = new FormControl<number | null>(null);
  readonly codigoBarrasControl = new FormControl('', { nonNullable: true });

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.stockService.stockConsolidado({
        bodegaId: this.bodegaControl.value ?? undefined,
        productoId: this.productoControl.value ?? undefined,
        codigoBarras: this.codigoBarrasControl.value.trim() || undefined,
        pagina,
        tamanio: PAGE_SIZE,
      }).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_STOCK));
        return of(null);
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(data => {
      if (data) {
        this.datos.set(data);
        this.warehouses.ensureLocations(data.contenido.map(c => c.bodegaId));
      }
      this.cargando.set(false);
    });
  }

  ngOnInit(): void {
    this.productoControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cargar());
    this.bodegaService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: bodegas => this.bodegas.set(bodegas),
      error: err => this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_BODEGAS)),
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.productoControl.setValue(this.numberParam(params.get('productoId')), { emitEvent: false });
      this.bodegaControl.setValue(this.numberParam(params.get('bodegaId')), { emitEvent: false });
      this.codigoBarrasControl.setValue(params.get('codigoBarras') ?? '', { emitEvent: false });
      this.cargar();
    });
  }

  openLabel(item: ContenedorStockResponse): void {
    this.labelTitle.set(this.labelUi.CONTAINER_TITLE(item.codigoBarras));
    this.labelSource.set(this.etiquetas.contenedor(item.contenedorId, `contenedor-${item.codigoBarras}`));
    this.labelVisible.set(true);
  }

  scanBarcode(code: string): void {
    this.codigoBarrasControl.setValue(code.trim());
    this.cargar();
  }

  private numberParam(value: string | null): number | null {
    const parsed = Number(value);
    return value && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }
}
