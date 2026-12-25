import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { KardexService, BodegaService, SessionService } from '@core/services';
import { BodegaResponse, OperacionResponse, PaginaResponse } from '@core/models';

type KardexTagSeverity = 'success' | 'danger' | 'info';

type KardexRow = OperacionResponse & {
  cantidadSeverity: KardexTagSeverity;
  tipoLabel: string;
  cantidadLabel: string;
  precioUnitarioLabel: string | number;
  numeroLoteLabel: string;
  referenciaLabel: string;
  bodegaLabel: string;
};

const PAGE_SIZE = 20;

@Component({
  selector: 'app-kardex-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductoPickerComponent, ProductoLabelComponent, DatePipe, ReactiveFormsModule, TableModule, TagModule, InputTextModule, MessageModule],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    <div class="filters">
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
        (keyup.enter)="cargar()"
      />
    </div>

    @if (error()) {
      <p-message severity="error" [text]="error()!" />
    }
    @if (bodegasError()) {
      <p-message severity="warn" [text]="bodegasError()!" />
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
            <th>{{ ui.COLUMNS.DATE }}</th>
            <th>{{ ui.COLUMNS.TYPE }}</th>
            <th>{{ ui.COLUMNS.BARCODE }}</th>
            <th>{{ ui.COLUMNS.PRODUCT }}</th>
            <th>{{ ui.COLUMNS.BODEGA }}</th>
            <th style="text-align:right">{{ ui.COLUMNS.QUANTITY }}</th>
            <th style="text-align:right">{{ ui.COLUMNS.PRICE }}</th>
            <th>{{ ui.COLUMNS.LOT }}</th>
            <th>{{ ui.COLUMNS.REFERENCE }}</th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-op>
          <tr>
            <td>{{ op.fechaOperacion | date:'short' }}</td>
            <td><p-tag [value]="op.tipoLabel" [severity]="op.cantidadSeverity" /></td>
            <td><code>{{ op.codigoBarras }}</code></td>
            <td><app-producto-label [id]="op.productoId" /></td>
            <td>{{ op.bodegaLabel }}</td>
            <td style="text-align:right;font-weight:600" [class.positive]="op.cantidad > 0" [class.negative]="op.cantidad < 0">
              {{ op.cantidadLabel }}
            </td>
            <td style="text-align:right">{{ op.precioUnitarioLabel }}</td>
            <td>{{ op.numeroLoteLabel }}</td>
            <td>{{ op.referenciaLabel }}</td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="9" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
    </p-table>
  `,
  styles: [`
    .filter-product { min-width: 16rem; flex: 1 1 16rem; max-width: 24rem; }
    .filters { display: flex; gap: 0.75rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .positive { color: var(--p-green-500); }
    .negative { color: var(--p-red-500); }
  `]
})
export class KardexPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly kardexService = inject(KardexService);

  readonly ui = INVENTARIO_UI.KARDEX;
  readonly pageSize = PAGE_SIZE;
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly catalogReadable = inject(SessionService).canReadCatalog();
  private readonly requests = new Subject<number>();
  private readonly bodegaService = inject(BodegaService);
  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly bodegaNames = computed(() => new Map(this.bodegas().map(b => [b.id, `${b.codigo} · ${b.nombre}`])));
  readonly productoControl = new FormControl<number | null>(null);
  readonly datos = signal<PaginaResponse<OperacionResponse>>({
    contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly rows = computed<KardexRow[]>(() =>
    this.datos().contenido.map(item => ({
      ...item,
      tipoLabel: this.ui.TYPE_LABELS[item.tipoOperacionCodigo] ?? item.tipoOperacionCodigo,
      cantidadSeverity: item.cantidad > 0 ? 'success' : item.cantidad < 0 ? 'danger' : 'info',
      cantidadLabel: `${item.cantidad > 0 ? '+' : ''}${item.cantidad}`,
      precioUnitarioLabel: item.precioUnitario ?? this.emptyValue,
      numeroLoteLabel: item.numeroLote || this.emptyValue,
      bodegaLabel: this.bodegaNames().get(item.bodegaId) ?? `#${item.bodegaId}`,
      referenciaLabel: item.tipoReferencia ? `${this.ui.REFERENCE_LABELS[item.tipoReferencia] ?? item.tipoReferencia} #${item.referenciaId}` : this.emptyValue,
    }))
  );
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);
  readonly bodegasError = signal<string | null>(null);
  readonly codigoBarrasControl = new FormControl('', { nonNullable: true });

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.kardexService.consultar({
        codigoBarras: this.codigoBarrasControl.value.trim() || undefined,
        productoId: this.productoControl.value ?? undefined,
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
    this.bodegaService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: b => this.bodegas.set(b),
      error: () => this.bodegasError.set(this.ui.BODEGAS_ERROR),
    });
    this.productoControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cargar());
    this.cargar();
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }
}
