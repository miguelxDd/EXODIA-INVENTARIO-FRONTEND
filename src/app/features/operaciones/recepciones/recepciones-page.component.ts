import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Subject, catchError, of, switchMap, tap, map } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { MessageModule } from 'primeng/message';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { AUTHOR_UI, INVENTARIO_UI, RESPALDO_UI, UI_MESSAGES, DOCUMENT_FILTERS_UI } from '@core/constants';
import { CatalogoMhService, EtiquetaService, RecepcionService, SessionService, UnidadService } from '@core/services';
import { DocumentRefComponent } from '@shared/components/document-ref/document-ref.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { RecepcionUbicarDialogComponent } from './recepcion-ubicar-dialog.component';
import { RecepcionResponse, PaginaResponse, DocumentFilters, DevolucionPorRecibir } from '@core/models';
import { focusedDocument } from '@core/utils/focused-document';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { TooltipModule } from 'primeng/tooltip';
import { AdjuntarDocumentoDialogComponent, MovimientoSinDocumento } from '@shared/components/documento-respaldo/adjuntar-documento-dialog.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { DevolucionesPorRecibirComponent } from './devoluciones-por-recibir.component';
import { RecepcionFormDialogComponent } from './recepcion-form-dialog.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { DocumentFiltersComponent } from '../document-filters/document-filters.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { formatAmount } from '@core/utils/format-money';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { injectSeesCosts } from '@core/utils/inject-sees-costs';

type RecepcionRow = RecepcionResponse & {
  lineCount: number;
  tipoLabel: string;
  estadoLabel: string;
};

const PAGE_SIZE = 20;

@Component({
  selector: 'app-recepciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DevolucionesPorRecibirComponent, RequiereDirective, DayTimePipe, LoadErrorComponent, UsuarioNombreComponent, DocumentFiltersComponent, TerceroLabelComponent, RecepcionUbicarDialogComponent, AdjuntarDocumentoDialogComponent, TooltipModule, BodegaLabelComponent, LocationLabelComponent, DocumentRefComponent, DatePipe, TableModule, ButtonModule, TagModule, MessageModule, ProductoLabelComponent, RecepcionFormDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'inventario.recepcion.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="openForm(null)" />
    </div>

    <app-devoluciones-por-recibir (receive)="openForm($event)" />

    <section class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()!" (retry)="cargar(currentPage())" />
      }

      @if (feedback()) {
        <p-message severity="success" [text]="feedback()!" />
      }
      @if (actionError()) {
        <p-message severity="error" [text]="actionError()!" />
      }
      @if (lastCreated(); as recent) {
        <div class="next-steps" role="group" [attr.aria-label]="ui.NEXT_STEPS">
          <p-button *appRequiere="'inventario.etiqueta.imprimir'" type="button" [label]="ui.PRINT_ALL" icon="pi pi-print" severity="secondary" size="small"
            [loading]="printing() === recent.id" (onClick)="printAll(recent)" />
          <p-button *appRequiere="'inventario.movimiento.ejecutar'" type="button" [label]="ui.PUT_AWAY" icon="pi pi-arrow-right-arrow-left" severity="secondary" size="small"
            (onClick)="askPutAway(recent)" />
        </div>
      }

      @if (focus.error()) {
        <p-message severity="error" [text]="focus.error()!" />
      }
      @if (focus.document(); as focused) {
        <p-message severity="info" [text]="focusUi.SHOWING(focused.numeroRecepcion)" />
        <p-button type="button" [label]="focusUi.SHOW_ALL" icon="pi pi-list" severity="secondary" size="small" (onClick)="focus.clear()" />
      }

      <app-document-filters (changed)="applyFilters($event)" />

      @if (!error() || focus.document()) {
      <p-table
          [value]="rows()"
          [loading]="cargando()"
          [paginator]="!focus.document()"
          [rows]="pageSize"
          [first]="currentPage() * pageSize"
          [totalRecords]="datos().totalElementos"
          [lazy]="true"
          (onLazyLoad)="onPageChange($event)"
          [showCurrentPageReport]="true"
          currentPageReportTemplate="{first} - {last} de {totalRecords}"
          [rowHover]="true"
          dataKey="id"
          [expandedRowKeys]="focusedKeys()"
          styleClass="p-datatable-sm"
        >
          <ng-template pTemplate="header">
            <tr>
              <th style="width:3rem"></th>
              <th>{{ ui.COLUMNS.NUMBER }}</th>
              <th>{{ ui.COLUMNS.TYPE }}</th>
              <th>{{ ui.COLUMNS.BODEGA }}</th>
              <th>{{ ui.COLUMNS.STATE }}</th>
              <th>{{ ui.COLUMNS.LINES }}</th>
              <th>{{ ui.COLUMNS.DATE }}</th>
              <th>{{ authorUi.REGISTERED_BY }}</th>
              <th [attr.aria-label]="ui.ACTIONS_ARIA"></th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-r let-expanded="expanded">
            <tr [class.focused-row]="focus.id() === r.id">
              <td>
                <p-button type="button" [pRowToggler]="r" [text]="true" [rounded]="true" size="small"
                  [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" [ariaLabel]="ui.EXPAND_ROW" />
              </td>
              <td><code>{{ r.numeroRecepcion }}</code></td>
              <td>{{ r.tipoLabel }}</td>
              <td><app-bodega-label [id]="r.bodegaId" /></td>
              <td><p-tag [value]="r.estadoLabel" severity="info" /></td>
              <td>{{ r.lineCount }}</td>
              <td>{{ r.creadoEn | appDayTime }}</td>
              <td><app-usuario-nombre [id]="r.creadoPor" /></td>
              <td class="actions">
                <p-button icon="pi pi-print" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="ui.PRINT_ALL" [ariaLabel]="ui.PRINT_ALL"
                  [loading]="printing() === r.id" (onClick)="printAll(r)" />
                <p-button icon="pi pi-arrow-right-arrow-left" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="ui.PUT_AWAY"
                  [ariaLabel]="ui.PUT_AWAY" (onClick)="askPutAway(r)" />
                <p-button icon="pi pi-paperclip" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="respaldoUi.ATTACH"
                  [ariaLabel]="respaldoUi.ATTACH" (onClick)="askAttach(r)" />
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="expandedrow" let-r>
            <tr>
              <td></td>
              <td colspan="8">
                <p class="note"><strong>{{ authorUi.REGISTERED_BY }}:</strong>&ngsp;<app-usuario-nombre [id]="r.creadoPor" [detail]="true" /></p>
                @if (r.proveedorId) { <p class="note"><strong>{{ ui.SUPPLIER_LABEL }}:</strong>&ngsp;<app-tercero-label [id]="r.proveedorId" /></p> }
                @if (sourceType(r.tipoRecepcion); as type) {
                  <p class="note"><strong>{{ ui.SOURCE_DOCUMENT }}:</strong>&ngsp;<app-document-ref [type]="type" [id]="r.referenciaOrigenId" /></p>
                }
                @if (r.comentarios) { <p class="note"><strong>{{ ui.COMMENTS_LABEL }}:</strong> {{ r.comentarios }}</p> }
                <table class="lines-table">
                  <thead>
                    <tr>
                      <th>{{ ui.LINE_COLUMNS.PRODUCT }}</th>
                      <th class="num">{{ ui.LINE_COLUMNS.QUANTITY }}</th>
                      <th>{{ ui.LINE_COLUMNS.LOT }}</th>
                      <th>{{ ui.LINE_COLUMNS.BARCODE }}</th>
                      <th>{{ ui.LINE_COLUMNS.LOCATION }}</th>
                      @if (seesCosts()) { <th class="num">{{ ui.UNIT_PRICE_COLUMN }}</th> }
                      <th>{{ ui.EXPIRY_COLUMN }}</th>
                      <th class="num">{{ ui.MERMA_COLUMN }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (l of r.lineas; track l.id) {
                      <tr>
                        <td><app-producto-label [id]="l.productoId" /></td>
                        <td class="num">{{ l.cantidad }} {{ unitName(l.unidadId) }}</td>
                        <td>{{ l.numeroLote || emptyValue }}</td>
                        <td><code>{{ l.codigoBarras }}</code>
                          @if (l.barcodeReutilizado) { <small class="extra">{{ ui.REUSED }}</small> }
                          @if (l.numeroSerie) { <small class="extra">{{ ui.SERIAL_SHORT }} {{ l.numeroSerie }}</small> }
                          @if (l.paisOrigenCodigo) { <small class="extra">{{ ui.ORIGIN_SHORT }}: {{ countryName(l.paisOrigenCodigo) }}</small> }
                          @if (l.infoGarantia) { <small class="extra">{{ ui.WARRANTY }}: {{ l.infoGarantia }}</small> }
                          @if (l.proveedorId && l.proveedorId !== r.proveedorId) { <small class="extra"><app-tercero-label [id]="l.proveedorId" /></small> }
                        </td>
                        <td><app-location-label [bodegaId]="r.bodegaId" [ubicacionId]="l.ubicacionId" [compact]="true" /></td>
                        @if (seesCosts()) { <td class="num">{{ priceLabel(l.precioUnitario) }}</td> }
                        <td>{{ l.fechaVencimiento ? (l.fechaVencimiento | date: 'dd/MM/yyyy') : emptyValue }}</td>
                        <td class="num">{{ l.cantidadMerma || emptyValue }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="9" class="empty-msg">{{ emptyText() }}</td></tr>
          </ng-template>
        </p-table>
      }

        <app-recepcion-form-dialog [(visible)]="formVisible" [returnToReceive]="receiving()" (created)="onCreated($event)" />
        <app-recepcion-ubicar-dialog [(visible)]="putAwayVisible" [recepcion]="puttingAway()" (moved)="onMoved($event)" />
        <app-adjuntar-documento-dialog [(visible)]="attachVisible" [movement]="attaching()" (attached)="onAttached($event)" />
    </section>
  `,
  styles: [`
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .actions { white-space: nowrap; }
    .next-steps { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem; }
    .lines-table .num { text-align: right; }
    .extra { display: block; color: var(--p-text-muted-color); }
    .note { margin: 0.25rem 0.75rem; overflow-wrap: anywhere; }
  `]
})
export class RecepcionesPageComponent implements OnInit {
  readonly seesCosts = injectSeesCosts();
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly recepcionService = inject(RecepcionService);
  private readonly etiquetas = inject(EtiquetaService);

  readonly ui = INVENTARIO_UI.RECEPCIONES;
  readonly common = INVENTARIO_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  private readonly countryNames = toSignal(
    inject(CatalogoMhService).paises().pipe(
      map(list => new Map(list.map(c => [c.codigo, c.nombre]))),
      catchError(() => of(new Map<string, string>())),
    ),
    { initialValue: new Map<string, string>() });
  private readonly units = toSignal(
    inject(SessionService).can('catalogo.producto.consultar')
      ? inject(UnidadService).listar().pipe(
        map(units => new Map(units.map(u => [u.id, u.codigo]))),
        catchError(() => of(new Map<number, string>())))
      : of(new Map<number, string>()),
    { initialValue: new Map<number, string>() });
  private readonly requests = new Subject<number>();
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly formVisible = signal(false);
  readonly receiving = signal<DevolucionPorRecibir | null>(null);
  private readonly pendingReturns = viewChild(DevolucionesPorRecibirComponent);
  readonly datos = signal<PaginaResponse<RecepcionResponse>>({
    contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly rows = computed<RecepcionRow[]>(() =>
    this.source().map(item => ({
      ...item,
      lineCount: item.lineas?.length ?? 0,
      tipoLabel: this.ui.TYPE_LABELS[item.tipoRecepcion] ?? item.tipoRecepcion,
      estadoLabel: this.ui.STATE_LABELS[item.estado] ?? item.estado,
    }))
  );
  readonly focus = focusedDocument(id => this.recepcionService.obtenerPorId(id));
  readonly focusUi = INVENTARIO_UI.FOCUS;
  readonly attachVisible = signal(false);
  readonly attaching = signal<MovimientoSinDocumento | null>(null);
  readonly respaldoUi = RESPALDO_UI;
  readonly feedback = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly lastCreated = signal<RecepcionResponse | null>(null);
  readonly printing = signal<number | null>(null);
  readonly putAwayVisible = signal(false);
  readonly puttingAway = signal<RecepcionResponse | null>(null);
  private readonly source = computed(() => {
    const focused = this.focus.document();
    return focused ? [focused] : this.datos().contenido;
  });
  readonly focusedKeys = computed<Record<string, boolean>>(() => {
    const focused = this.focus.document();
    return focused ? { [focused.id]: true } : {};
  });
  readonly filters = signal<DocumentFilters>({});
  readonly emptyText = computed(() =>
    Object.values(this.filters()).some(v => v !== undefined) ? DOCUMENT_FILTERS_UI.EMPTY : this.ui.EMPTY);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.recepcionService.listar(pagina, PAGE_SIZE, this.filters()).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_RECEPCIONES));
        return of(null);
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(data => {
      if (data) this.datos.set(data);
      this.cargando.set(false);
    });
  }

  ngOnInit(): void {
    this.cargar();
  }

  applyFilters(filters: DocumentFilters): void {
    this.filters.set(filters);
    this.focus.clear();
    this.cargar(0);
  }

  priceLabel(price: number | null | undefined): string {
    return price == null ? this.emptyValue : formatAmount(price);
  }

  countryName(code: string): string {
    return this.countryNames().get(code) ?? this.ui.ORIGIN_UNKNOWN;
  }

  unitName(id: number | null | undefined): string {
    return id == null ? '' : this.units().get(id) ?? '';
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  openForm(pending: DevolucionPorRecibir | null): void {
    this.receiving.set(pending);
    this.formVisible.set(true);
  }

  onCreated(recepcion: RecepcionResponse): void {
    this.pendingReturns()?.load();
    this.feedback.set(this.ui.CREATED_NUMBER(recepcion.numeroRecepcion));
    this.actionError.set(null);
    this.lastCreated.set(recepcion);
    this.cargar(0);
  }

  printAll(recepcion: RecepcionResponse): void {
    if (this.printing() !== null) return;
    this.printing.set(recepcion.id);
    this.actionError.set(null);
    this.etiquetas.batchZpl({ recepcionId: recepcion.id }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.printing.set(null);
        downloadBlob(blob, this.ui.PRINT_ALL_FILE(recepcion.numeroRecepcion));
        this.feedback.set(this.ui.PRINT_ALL_DONE(recepcion.numeroRecepcion));
      },
      error: err => {
        this.printing.set(null);
        this.actionError.set(inventarioErrorMessage(err, this.ui.PRINT_ALL_ERROR));
      },
    });
  }

  askPutAway(recepcion: RecepcionResponse): void {
    this.actionError.set(null);
    this.puttingAway.set(recepcion);
    this.putAwayVisible.set(true);
  }

  onMoved(message: string): void {
    this.feedback.set(message);
    this.cargar(this.currentPage());
  }

  /** Kind of the document a receipt comes from; null for one captured by hand. */
  sourceType(receptionType: string): 'ORDEN_COMPRA' | 'VENTA' | null {
    if (receptionType === 'ORDEN_COMPRA') return 'ORDEN_COMPRA';
    return receptionType === 'DEVOLUCION' ? 'VENTA' : null;
  }

  askAttach(item: RecepcionResponse): void {
    this.attaching.set({ tipo: 'RECEPCION', id: item.id, numero: item.numeroRecepcion });
    this.attachVisible.set(true);
  }

  onAttached(movement: MovimientoSinDocumento): void {
    this.feedback.set(this.respaldoUi.ATTACH_SUCCESS(movement.numero));
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }
}
