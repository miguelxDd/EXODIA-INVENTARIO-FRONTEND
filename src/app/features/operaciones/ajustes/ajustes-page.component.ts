import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Subject, catchError, map, of, switchMap, tap } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { MessageModule } from 'primeng/message';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { AUTHOR_UI, INVENTARIO_UI, RESPALDO_UI, UI_MESSAGES, DOCUMENT_FILTERS_UI } from '@core/constants';
import { focusedDocument } from '@core/utils/focused-document';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { TooltipModule } from 'primeng/tooltip';
import { AdjuntarDocumentoDialogComponent, MovimientoSinDocumento } from '@shared/components/documento-respaldo/adjuntar-documento-dialog.component';
import { AjusteService, SessionService, UnidadService, WarehouseCacheService } from '@core/services';
import { AjusteResponse, PaginaResponse, DocumentFilters } from '@core/models';
import { AjusteFormDialogComponent } from './ajuste-form-dialog.component';
import { DocumentFiltersComponent } from '../document-filters/document-filters.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { formatAmount } from '@core/utils/format-money';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { injectSeesCosts } from '@core/utils/inject-sees-costs';

type AjusteRow = AjusteResponse & {
  lineCount: number;
  motivoLabel: string;
  estadoLabel: string;
};

const PAGE_SIZE = 20;

@Component({
  selector: 'app-ajustes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, DayTimePipe, LoadErrorComponent, UsuarioNombreComponent, DocumentFiltersComponent, AdjuntarDocumentoDialogComponent, TooltipModule, BodegaLabelComponent, DatePipe, TableModule, ButtonModule, TagModule, MessageModule, AjusteFormDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'inventario.ajuste.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="formVisible.set(true)" />
    </div>

    @if (error()) {
      <app-load-error [message]="error()!" (retry)="cargar(currentPage())" />
    }
    @if (warehouses.bodegasFailed()) {
      <app-load-error severity="warn" [message]="warehouseUi.BODEGAS_ERROR" (retry)="warehouses.loadBodegas(true)" />
    }
    @if (feedback()) {
      <p-message severity="success" [text]="feedback()!" />
    }

    @if (focus.error()) {
      <p-message severity="error" [text]="focus.error()!" />
    }
    @if (focus.document(); as focused) {
      <p-message severity="info" [text]="focusUi.SHOWING(focused.numeroAjuste)" />
      <p-button type="button" [label]="focusUi.SHOW_ALL" icon="pi pi-list" severity="secondary" size="small" (onClick)="focus.clear()" />
    }

    <app-document-filters (changed)="applyFilters($event)" />

    @if (!error() || focus.document()) {
    <p-table
        dataKey="id"
        [expandedRowKeys]="focusedKeys()"
        [paginator]="!focus.document()"
        [value]="rows()"
        [loading]="cargando()"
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
            <th style="width:3rem"></th>
            <th>{{ ui.COLUMNS.NUMBER }}</th>
            <th>{{ ui.COLUMNS.TYPE }}</th>
            <th>{{ ui.COLUMNS.BODEGA }}</th>
            <th>{{ ui.COLUMNS.REASON }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th>{{ ui.COLUMNS.LINES }}</th>
            <th>{{ ui.COLUMNS.DATE }}</th>
            <th>{{ authorUi.REGISTERED_BY }}</th>
            <th [attr.aria-label]="respaldoUi.ATTACH"></th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-a let-expanded="expanded">
          <tr>
            <td>
              <p-button type="button" [pRowToggler]="a" [text]="true" [rounded]="true" size="small"
                [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" [ariaLabel]="ui.EXPAND_ROW" />
            </td>
            <td><code>{{ a.numeroAjuste }}</code></td>
            <td>{{ a.tipoAjusteNombre }}</td>
            <td><app-bodega-label [id]="a.bodegaId" /></td>
            <td>{{ a.motivoLabel }}</td>
            <td><p-tag [value]="a.estadoLabel" severity="info" /></td>
            <td>{{ a.lineCount }}</td>
            <td>{{ a.creadoEn | appDayTime }}</td>
            <td><app-usuario-nombre [id]="a.creadoPor" /></td>
            <td>
              <p-button *appRequiere="'inventario.registro_control.adjuntar'" icon="pi pi-paperclip" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="respaldoUi.ATTACH"
                [ariaLabel]="respaldoUi.ATTACH" (onClick)="askAttach(a)" />
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="expandedrow" let-a>
          <tr>
            <td></td>
            <td colspan="9">
              <p class="note"><strong>{{ authorUi.REGISTERED_BY }}:</strong>&ngsp;<app-usuario-nombre [id]="a.creadoPor" [detail]="true" /></p>
              <table class="lines-table">
                <thead>
                  <tr>
                    <th>{{ ui.LINE_COLUMNS.BARCODE }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.BEFORE }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.AFTER }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.DIFF }}</th>
                    @if (seesCosts()) { <th class="num">{{ ui.PREVIOUS_PRICE }}</th> }
                    @if (seesCosts()) { <th class="num">{{ ui.LINE_COLUMNS.PRICE }}</th> }
                  </tr>
                </thead>
                <tbody>
                  @for (l of a.lineas; track l.id) {
                    <tr>
                      <td><code>{{ l.codigoBarras }}</code></td>
                      <td class="num">{{ l.cantidadAnterior ?? emptyValue }} {{ unitName(l.unidadId) }}</td>
                      <td class="num">{{ l.cantidadNueva ?? emptyValue }}</td>
                      <td class="num">{{ l.cantidadAjuste ?? emptyValue }}</td>
                      @if (seesCosts()) { <td class="num">{{ priceLabel(l.precioAnterior) }}</td> }
                      @if (seesCosts()) { <td class="num">{{ priceLabel(l.precioNuevo) }}</td> }
                    </tr>
                  }
                </tbody>
              </table>
              @if (a.asignaciones?.length) {
                <h4>{{ ui.TAKEN_TITLE }}</h4>
                <ul>
                  @for (x of a.asignaciones; track $index) {
                    <li><code>{{ x.codigoContenedor }}</code> · {{ x.cantidad }} {{ unitName(x.unidadId) }}
                      @if (x.numeroLote) { · {{ containerUi.LOT }} {{ x.numeroLote }} }
                      @if (x.fechaVencimiento) { · {{ x.fechaVencimiento | date: 'dd/MM/yyyy' }} }
                    </li>
                  }
                </ul>
              }
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="10" class="empty-msg">{{ emptyText() }}</td></tr>
        </ng-template>
      </p-table>
    }

      <app-ajuste-form-dialog [(visible)]="formVisible" (created)="onCreated()" />
      <app-adjuntar-documento-dialog [(visible)]="attachVisible" [movement]="attaching()" (attached)="onAttached($event)" />
  `,
  styles: [`
    .note { margin: 0.25rem 0.75rem; overflow-wrap: anywhere; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem; }
    .lines-table .num { text-align: right; }
  `]
})
export class AjustesPageComponent implements OnInit {
  readonly seesCosts = injectSeesCosts();
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly ajusteService = inject(AjusteService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = INVENTARIO_UI.AJUSTES;
  readonly containerUi = INVENTARIO_UI.CONTENEDOR_PICKER;
  private readonly units = toSignal(
    inject(SessionService).can('catalogo.producto.consultar')
      ? inject(UnidadService).listar().pipe(
        map(units => new Map(units.map(u => [u.id, u.codigo]))),
        catchError(() => of(new Map<number, string>())))
      : of(new Map<number, string>()),
    { initialValue: new Map<number, string>() });
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly pageSize = PAGE_SIZE;
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  private readonly requests = new Subject<number>();
  readonly formVisible = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly datos = signal<PaginaResponse<AjusteResponse>>({
    contenido: [], pagina: 0, tamanio: PAGE_SIZE, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly focus = focusedDocument(id => this.ajusteService.obtenerPorId(id));
  readonly focusUi = INVENTARIO_UI.FOCUS;
  readonly attachVisible = signal(false);
  readonly attaching = signal<MovimientoSinDocumento | null>(null);
  readonly respaldoUi = RESPALDO_UI;
  private readonly source = computed(() => {
    const focused = this.focus.document();
    return focused ? [focused] : this.datos().contenido;
  });
  readonly focusedKeys = computed<Record<string, boolean>>(() => {
    const focused = this.focus.document();
    return focused ? { [focused.id]: true } : {};
  });
  readonly rows = computed<AjusteRow[]>(() =>
    this.source().map(item => ({
      ...item,
      lineCount: item.lineas?.length ?? 0,
      motivoLabel: [item.motivoAjusteNombre, item.motivo].filter(Boolean).join(' · ') || this.emptyValue,
      estadoLabel: this.ui.STATE_LABELS[item.estado] ?? item.estado,
    }))
  );
  readonly filters = signal<DocumentFilters>({});
  priceLabel(price: number | null | undefined): string {
    return price == null ? this.emptyValue : formatAmount(price);
  }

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
      switchMap(pagina => this.ajusteService.listar(pagina, PAGE_SIZE, this.filters()).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_AJUSTES));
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
    this.cargar();
  }

  applyFilters(filters: DocumentFilters): void {
    this.filters.set(filters);
    this.focus.clear();
    this.cargar(0);
  }

  unitName(id: number | null | undefined): string {
    return id == null ? '' : this.units().get(id) ?? '';
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onCreated(): void {
    this.feedback.set(this.ui.CREATED);
    this.cargar(0);
  }

  askAttach(item: AjusteResponse): void {
    this.attaching.set({ tipo: 'AJUSTE', id: item.id, numero: item.numeroAjuste });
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
