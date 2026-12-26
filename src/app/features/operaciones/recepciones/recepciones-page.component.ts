import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { MessageModule } from 'primeng/message';
import { INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { BodegaService, RecepcionService } from '@core/services';
import { BodegaResponse, RecepcionResponse, PaginaResponse } from '@core/models';
import { focusedDocument } from '@core/utils/focused-document';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { RecepcionFormDialogComponent } from './recepcion-form-dialog.component';

type RecepcionRow = RecepcionResponse & {
  lineCount: number;
  bodegaLabel: string;
  tipoLabel: string;
  estadoLabel: string;
};

const PAGE_SIZE = 20;

@Component({
  selector: 'app-recepciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TableModule, ButtonModule, TagModule, MessageModule, ProductoLabelComponent, RecepcionFormDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="formVisible.set(true)" />
    </div>

    @if (error()) {
      <p-message severity="error" [text]="error()!" />
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="cargar(currentPage())" />
    }
    @if (bodegasError()) {
      <p-message severity="warn" [text]="bodegasError()!" />
    }

    @if (focus.error()) {
      <p-message severity="error" [text]="focus.error()!" />
    }
    @if (focus.document(); as focused) {
      <p-message severity="info" [text]="focusUi.SHOWING(focused.numeroRecepcion)" />
      <p-button type="button" [label]="focusUi.SHOW_ALL" icon="pi pi-list" severity="secondary" size="small" (onClick)="focus.clear()" />
    }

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
            <td>{{ r.bodegaLabel }}</td>
            <td><p-tag [value]="r.estadoLabel" severity="info" /></td>
            <td>{{ r.lineCount }}</td>
            <td>{{ r.creadoEn | date:'short' }}</td>
          </tr>
        </ng-template>
        <ng-template pTemplate="expandedrow" let-r>
          <tr>
            <td></td>
            <td colspan="6">
              <table class="lines-table">
                <thead>
                  <tr>
                    <th>{{ ui.LINE_COLUMNS.PRODUCT }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.QUANTITY }}</th>
                    <th>{{ ui.LINE_COLUMNS.LOT }}</th>
                    <th>{{ ui.LINE_COLUMNS.BARCODE }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of r.lineas; track l.id) {
                    <tr>
                      <td><app-producto-label [id]="l.productoId" /></td>
                      <td class="num">{{ l.cantidad }}</td>
                      <td>{{ l.numeroLote || emptyValue }}</td>
                      <td><code>{{ l.codigoBarras }}</code></td>
                    </tr>
                  }
                </tbody>
              </table>
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="7" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>

      <app-recepcion-form-dialog [(visible)]="formVisible" (created)="onCreated()" />
  `,
  styles: [`
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem; }
    .lines-table .num { text-align: right; }
  `]
})
export class RecepcionesPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly recepcionService = inject(RecepcionService);
  private readonly bodegaService = inject(BodegaService);

  readonly ui = INVENTARIO_UI.RECEPCIONES;
  readonly common = INVENTARIO_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  private readonly typeLabels = new Map<string, string>(this.ui.TYPES.map(t => [t.value, t.label]));
  private readonly requests = new Subject<number>();
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly formVisible = signal(false);
  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly bodegaNames = computed(() => new Map(this.bodegas().map(b => [b.id, `${b.codigo} · ${b.nombre}`])));
  readonly datos = signal<PaginaResponse<RecepcionResponse>>({
    contenido: [], pagina: 0, tamanio: 20, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly rows = computed<RecepcionRow[]>(() =>
    this.source().map(item => ({
      ...item,
      lineCount: item.lineas?.length ?? 0,
      tipoLabel: this.typeLabels.get(item.tipoRecepcion) ?? item.tipoRecepcion,
      estadoLabel: this.ui.STATE_LABELS[item.estado] ?? item.estado,
      bodegaLabel: this.bodegaNames().get(item.bodegaId) ?? `#${item.bodegaId}`,
    }))
  );
  readonly focus = focusedDocument(id => this.recepcionService.obtenerPorId(id));
  readonly focusUi = INVENTARIO_UI.FOCUS;
  private readonly source = computed(() => {
    const focused = this.focus.document();
    return focused ? [focused] : this.datos().contenido;
  });
  readonly focusedKeys = computed<Record<string, boolean>>(() => {
    const focused = this.focus.document();
    return focused ? { [focused.id]: true } : {};
  });
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);
  readonly bodegasError = signal<string | null>(null);

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.recepcionService.listar(pagina).pipe(catchError(err => {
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
    this.bodegaService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: b => this.bodegas.set(b),
      error: () => this.bodegasError.set(this.ui.BODEGAS_ERROR),
    });
    this.cargar();
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onCreated(): void {
    this.cargar(0);
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }
}
