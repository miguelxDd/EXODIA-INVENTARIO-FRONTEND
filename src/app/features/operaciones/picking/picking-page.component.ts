import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, of, switchMap, tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TagModule } from 'primeng/tag';
import { MessageModule } from 'primeng/message';
import { TooltipModule } from 'primeng/tooltip';
import { DocumentRefComponent } from '@shared/components/document-ref/document-ref.component';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { AUTHOR_UI, INVENTARIO_UI, RESPALDO_UI, UI_MESSAGES, DOCUMENT_FILTERS_UI } from '@core/constants';
import { focusedDocument } from '@core/utils/focused-document';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { PickingService, WarehouseCacheService } from '@core/services';
import { OrdenPickingResponse, PaginaResponse, RespaldoRequest, DocumentFilters } from '@core/models';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { PickingFormDialogComponent } from './picking-form-dialog.component';
import { PickingSurtidoDialogComponent } from './picking-surtido-dialog.component';
import { PickingExecuteDialogComponent } from './picking-execute-dialog.component';
import { AdjuntarDocumentoDialogComponent, MovimientoSinDocumento } from '@shared/components/documento-respaldo/adjuntar-documento-dialog.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { PickingReservationsComponent } from './picking-reservations.component';
import { DocumentFiltersComponent } from '../document-filters/document-filters.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

type TagSeverity = 'success' | 'danger' | 'info' | 'warn' | 'secondary';
type PickingAction = 'execute' | 'cancel' | 'close';
type Feedback = { severity: 'success' | 'error'; text: string };

type PickingRow = OrdenPickingResponse & {
  estadoSeverity: TagSeverity;
  estadoLabel: string;
  tipoLabel: string;
  lineCount: number;
  canAct: boolean;
  canPick: boolean;
  canAttach: boolean;
  executeLoading: boolean;
  cancelLoading: boolean;
  actionsDisabled: boolean;
};

const PAGE_SIZE = 20;
const SEVERITY: Record<string, TagSeverity> = { COMPLETADO: 'success', CANCELADO: 'danger', EN_PROCESO: 'warn', PARCIAL: 'warn', CERRADO: 'secondary' };

@Component({
  selector: 'app-picking-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, RequiereDeshabilitarDirective, DayTimePipe, LoadErrorComponent, UsuarioNombreComponent, DocumentFiltersComponent, PickingReservationsComponent, BodegaLabelComponent, DocumentRefComponent, TableModule, ButtonModule, ConfirmDialogModule, TagModule, MessageModule, TooltipModule, ProductoLabelComponent, PickingFormDialogComponent, PickingSurtidoDialogComponent, MotivoDialogComponent,
    PickingExecuteDialogComponent, AdjuntarDocumentoDialogComponent],
  providers: [ConfirmationService],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'inventario.picking.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="formVisible.set(true)" />
    </div>
    <section class="surface-panel">

      @if (error()) {
        <app-load-error [message]="error()!" (retry)="cargar(currentPage())" />
      }
      @if (warehouses.bodegasFailed()) {
        <app-load-error severity="warn" [message]="warehouseUi.BODEGAS_ERROR" (retry)="warehouses.loadBodegas(true)" />
      }
      @if (feedback()) {
        <p-message [severity]="feedback()!.severity" [text]="feedback()!.text" />
      }

      @if (focus.error()) {
        <p-message severity="error" [text]="focus.error()!" />
      }
      @if (focus.document(); as focused) {
        <p-message severity="info" [text]="focusUi.SHOWING(focused.numeroOrden)" />
        <p-button type="button" [label]="focusUi.SHOW_ALL" icon="pi pi-list" severity="secondary" size="small" (onClick)="focus.clear()" />
      }

      <app-document-filters [states]="ui.STATE_LABELS" (changed)="applyFilters($event)" />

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
              <th>{{ ui.COLUMNS.REFERENCE }}</th>
              <th>{{ ui.COLUMNS.STATE }}</th>
              <th>{{ ui.COLUMNS.LINES }}</th>
              <th>{{ ui.COLUMNS.DATE }}</th>
              <th>{{ authorUi.REGISTERED_BY }}</th>
              <th [attr.aria-label]="ui.ACTIONS_ARIA"></th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-p let-expanded="expanded">
            <tr [class.focused-row]="focus.id() === p.id">
              <td>
                <p-button type="button" [pRowToggler]="p" [text]="true" [rounded]="true" size="small"
                  [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" [ariaLabel]="ui.EXPAND_ROW" />
              </td>
              <td><code>{{ p.numeroOrden }}</code></td>
              <td>{{ p.tipoLabel }}</td>
              <td><app-bodega-label [id]="p.bodegaId" /></td>
              <td><app-document-ref [type]="p.tipoReferencia" [id]="p.referenciaId" /></td>
              <td><p-tag [value]="p.estadoLabel" [severity]="p.estadoSeverity" /></td>
              <td>{{ p.lineCount }}</td>
              <td>{{ p.creadoEn | appDayTime }}</td>
              <td><app-usuario-nombre [id]="p.creadoPor" /></td>
              <td class="actions">
                @if (p.canAttach) {
                  <p-button *appRequiere="'inventario.registro_control.adjuntar'" icon="pi pi-paperclip" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="respaldoUi.ATTACH" [ariaLabel]="respaldoUi.ATTACH"
                    [disabled]="p.actionsDisabled" (onClick)="askAttach(p)" />
                }
                @if (p.canPick) {
                  <p-button *appRequiere="'inventario.picking.surtir'" icon="pi pi-qrcode" [text]="true" [rounded]="true" [pTooltip]="ui.PICK" [ariaLabel]="ui.PICK"
                    [disabled]="p.actionsDisabled" (onClick)="openPick(p)" />
                  <p-button *appRequiere="'inventario.picking.ejecutar'" icon="pi pi-lock" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="ui.CLOSE_ORDER" [ariaLabel]="ui.CLOSE_ORDER"
                    [disabled]="p.actionsDisabled" (onClick)="askClose(p)" />
                }
                @if (p.canAct) {
                  <p-button *appRequiere="'inventario.picking.ejecutar'" icon="pi pi-play" [text]="true" [rounded]="true" severity="success" [pTooltip]="ui.EXECUTE" [ariaLabel]="ui.EXECUTE"
                    [loading]="p.executeLoading" [disabled]="p.actionsDisabled" (onClick)="askExecute(p)" />
                  <p-button appRequiereDeshabilitar="inventario.picking.cancelar" icon="pi pi-times" [text]="true" [rounded]="true" severity="danger" [requiereAyuda]="ui.CANCEL" [ariaLabel]="ui.CANCEL"
                    [loading]="p.cancelLoading" [disabled]="p.actionsDisabled" (onClick)="askCancel(p.id)" />
                }
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="expandedrow" let-p>
            <tr>
              <td></td>
              <td colspan="9">
                <p class="note"><strong>{{ authorUi.REGISTERED_BY }}:</strong>&ngsp;<app-usuario-nombre [id]="p.creadoPor" [detail]="true" /></p>
                @if (p.comentarios) { <p class="note"><strong>{{ ui.COMMENTS }}:</strong> {{ p.comentarios }}</p> }
                @if (p.motivoCierre) { <p class="note"><strong>{{ ui.CLOSE_REASON }}:</strong> {{ p.motivoCierre }}</p> }
                <table class="lines-table">
                  <thead>
                    <tr>
                      <th>{{ ui.LINE_COLUMNS.PRODUCT }}</th>
                      <th class="num">{{ ui.LINE_COLUMNS.REQUESTED }}</th>
                      <th class="num">{{ ui.LINE_COLUMNS.PICKED }}</th>
                      <th class="num">{{ ui.LINE_COLUMNS.PENDING }}</th>
                      <th>{{ ui.LINE_COLUMNS.TAKEN }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (l of p.lineas; track l.id) {
                      <tr>
                        <td><app-producto-label [id]="l.productoId" /></td>
                        <td class="num">{{ l.cantidadSolicitada }}</td>
                        <td class="num">{{ l.cantidadPickeada ?? emptyValue }}</td>
                        <td class="num">{{ l.cantidadPendiente }}</td>
                        <td>
                          @for (a of l.asignaciones; track a.id) { <code class="taken">{{ ui.TAKEN(a.codigoBarras, a.cantidadPickeada) }}</code> }
                          @empty { {{ emptyValue }} }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
                @if (p.canPick) { <app-picking-reservations [orderId]="p.id" [warehouseId]="p.bodegaId" /> }
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="10" class="empty-msg">{{ emptyText() }}</td></tr>
          </ng-template>
        </p-table>
      }

        <app-picking-form-dialog [(visible)]="formVisible" (created)="onCreated()" />
        <app-picking-surtido-dialog [(visible)]="pickVisible" [orden]="picking()" (updated)="onPicked($event)" />
        <app-motivo-dialog [(visible)]="closeVisible" [heading]="ui.CLOSE_TITLE(closing()?.numeroOrden ?? '')" [help]="ui.CLOSE_HELP"
          [confirmLabel]="ui.CLOSE_CONFIRM" [maxLength]="500" [busy]="active()?.type === 'close'" [error]="closeError()"
          (confirmed)="close($event)" />
        <app-picking-execute-dialog [(visible)]="executeVisible" [orden]="executing()" (confirmed)="execute($event)" />
        <app-adjuntar-documento-dialog [(visible)]="attachVisible" [movement]="attaching()" (attached)="onAttached($event)" />
        <p-confirmdialog />
    </section>
  `,
  styles: [`
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .actions { white-space: nowrap; }
    .note { margin: 0.25rem 0.75rem; overflow-wrap: anywhere; }
    .taken { display: inline-block; margin: 0 0.25rem 0.25rem 0; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem; }
    .lines-table .num { text-align: right; }
  `]
})
export class PickingPageComponent implements OnInit {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly pickingService = inject(PickingService);
  private readonly confirmation = inject(ConfirmationService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = INVENTARIO_UI.PICKING;
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly pageSize = PAGE_SIZE;
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  private readonly requests = new Subject<number>();
  readonly formVisible = signal(false);
  readonly pickVisible = signal(false);
  readonly picking = signal<OrdenPickingResponse | null>(null);
  readonly closeVisible = signal(false);
  readonly closing = signal<OrdenPickingResponse | null>(null);
  readonly closeError = signal('');
  readonly executeVisible = signal(false);
  readonly executing = signal<OrdenPickingResponse | null>(null);
  readonly attachVisible = signal(false);
  readonly attaching = signal<MovimientoSinDocumento | null>(null);
  readonly respaldoUi = RESPALDO_UI;
  readonly datos = signal<PaginaResponse<OrdenPickingResponse>>({
    contenido: [], pagina: 0, tamanio: PAGE_SIZE, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly focus = focusedDocument(id => this.pickingService.obtenerPorId(id));
  readonly focusUi = INVENTARIO_UI.FOCUS;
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
  readonly feedback = signal<Feedback | null>(null);
  readonly active = signal<{ id: number; type: PickingAction } | null>(null);

  readonly rows = computed<PickingRow[]>(() => {
    const active = this.active();
    return this.source().map(item => ({
      ...item,
      estadoSeverity: SEVERITY[item.estado] ?? 'info',
      estadoLabel: this.ui.STATE_LABELS[item.estado] ?? item.estado,
      tipoLabel: this.ui.TYPE_LABELS[item.tipoPicking] ?? item.tipoPicking,
      lineCount: item.lineas?.length ?? 0,
      canAct: item.estado === 'PENDIENTE',
      canPick: item.estado === 'PENDIENTE' || item.estado === 'PARCIAL',
      // Only an order that took stock out has a movement to document.
      canAttach: item.lineas?.some(l => (l.cantidadPickeada ?? 0) > 0) ?? false,
      executeLoading: active?.id === item.id && active.type === 'execute',
      cancelLoading: active?.id === item.id && active.type === 'cancel',
      actionsDisabled: this.cargando() || active !== null,
    }));
  });

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.pickingService.listar(pagina, PAGE_SIZE, this.filters()).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_PICKING));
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

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onCreated(): void {
    this.feedback.set({ severity: 'success', text: this.ui.CREATED });
    this.cargar(0);
  }

  askExecute(order: OrdenPickingResponse): void {
    this.executing.set(order);
    this.executeVisible.set(true);
  }

  execute(respaldo: RespaldoRequest): void {
    const order = this.executing();
    if (!order) return;
    this.run(order.id, 'execute', this.pickingService.ejecutar(order.id, respaldo), this.ui.EXECUTE_SUCCESS, this.ui.EXECUTE_ERROR);
  }

  askAttach(order: OrdenPickingResponse): void {
    this.feedback.set(null);
    this.attaching.set({ tipo: 'PICKING', id: order.id, numero: order.numeroOrden });
    this.attachVisible.set(true);
  }

  onAttached(movement: MovimientoSinDocumento): void {
    this.feedback.set({ severity: 'success', text: this.respaldoUi.ATTACH_SUCCESS(movement.numero) });
  }

  askCancel(id: number): void {
    this.confirm(this.ui.CANCEL_CONFIRM_HEADER, this.ui.CANCEL_CONFIRM, () =>
      this.run(id, 'cancel', this.pickingService.cancelar(id), this.ui.CANCEL_SUCCESS, this.ui.CANCEL_ERROR));
  }

  openPick(order: OrdenPickingResponse): void {
    this.feedback.set(null);
    this.picking.set(order);
    this.pickVisible.set(true);
  }

  onPicked(updated: OrdenPickingResponse): void {
    this.replace(updated);
    this.picking.set(updated);
    if (updated.estado === 'COMPLETADO') {
      this.pickVisible.set(false);
      this.feedback.set({ severity: 'success', text: this.ui.PICK_COMPLETED(updated.numeroOrden) });
    }
  }

  askClose(order: OrdenPickingResponse): void {
    this.feedback.set(null);
    this.closeError.set('');
    this.closing.set(order);
    this.closeVisible.set(true);
  }

  close(reason: string): void {
    const order = this.closing();
    if (!order || this.active()) return;
    this.closeError.set('');
    this.active.set({ id: order.id, type: 'close' });
    this.pickingService.cerrar(order.id, reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.active.set(null);
        this.closeVisible.set(false);
        this.replace(updated);
        this.feedback.set({ severity: 'success', text: this.ui.CLOSE_SUCCESS });
      },
      error: err => {
        this.active.set(null);
        this.closeError.set(inventarioErrorMessage(err, this.ui.CLOSE_ERROR));
      },
    });
  }

  private replace(updated: OrdenPickingResponse): void {
    this.datos.update(data => ({ ...data, contenido: data.contenido.map(item => item.id === updated.id ? updated : item) }));
    this.focus.replace(updated);
  }

  onPageChange(event: TableLazyLoadEvent): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? PAGE_SIZE));
    if (page !== this.currentPage()) this.cargar(page);
  }

  private confirm(header: string, message: string, accept: () => void): void {
    this.confirmation.confirm({
      header, message, accept, icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CONFIRM_YES, rejectLabel: this.ui.CONFIRM_NO,
      acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
    });
  }

  private run(id: number, type: PickingAction, request: Observable<OrdenPickingResponse>, success: string, failure: string): void {
    if (this.active()) return;
    this.feedback.set(null);
    this.active.set({ id, type });
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.replace(updated);
        this.feedback.set({ severity: 'success', text: success });
        this.active.set(null);
      },
      error: err => {
        this.feedback.set({ severity: 'error', text: inventarioErrorMessage(err, failure) });
        this.active.set(null);
      },
    });
  }
}
