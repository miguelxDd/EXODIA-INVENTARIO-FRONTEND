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
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { AUTHOR_UI, INVENTARIO_UI, UI_MESSAGES, DOCUMENT_FILTERS_UI } from '@core/constants';
import { focusedDocument } from '@core/utils/focused-document';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { TransferenciaService, WarehouseCacheService } from '@core/services';
import { TransferenciaResponse, PaginaResponse, DocumentFilters } from '@core/models';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TransferenciaFormDialogComponent } from './transferencia-form-dialog.component';
import { TransferenciaReceiveDialogComponent } from './transferencia-receive-dialog.component';
import { TransferenciaShortageDialogComponent } from './transferencia-shortage-dialog.component';
import { DocumentRefComponent } from '@shared/components/document-ref/document-ref.component';
import { TransferenciaConfirmDialogComponent } from './transferencia-confirm-dialog.component';
import { DocumentFiltersComponent } from '../document-filters/document-filters.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

type TagSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';
type TransferAction = 'confirm' | 'dispatch' | 'cancel';
type Feedback = { severity: 'success' | 'error'; text: string };

type TransferenciaRow = TransferenciaResponse & {
  estadoSeverity: TagSeverity;
  estadoLabel: string;
  tipoLabel: string;
  lineCount: number;
  canConfirm: boolean;
  canDispatch: boolean;
  canReceive: boolean;
  canCancel: boolean;
  canCloseShort: boolean;
  confirmLoading: boolean;
  dispatchLoading: boolean;
  cancelLoading: boolean;
  actionsDisabled: boolean;
};

const PAGE_SIZE = 20;
const SEVERITY: Record<string, TagSeverity> = {
  BORRADOR: 'secondary', CONFIRMADO: 'info', DESPACHADO: 'info', EN_TRANSITO: 'warn',
  RECIBIDO_PARCIAL: 'warn', RECIBIDO_COMPLETO: 'success', CANCELADO: 'danger', CIERRE_FORZADO: 'danger',
};

@Component({
  selector: 'app-transferencias-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, RequiereDeshabilitarDirective, DayTimePipe, LoadErrorComponent, UsuarioNombreComponent, DocumentFiltersComponent, TransferenciaConfirmDialogComponent, BodegaLabelComponent,
    TableModule, ButtonModule, ConfirmDialogModule, TagModule, MessageModule, TooltipModule,
    ProductoLabelComponent, TransferenciaFormDialogComponent, TransferenciaReceiveDialogComponent,
    TransferenciaShortageDialogComponent, DocumentRefComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'inventario.transferencia.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="openForm()" />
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
        <p-message severity="info" [text]="focusUi.SHOWING(focused.numeroTransferencia)" />
        <p-button type="button" [label]="focusUi.SHOW_ALL" icon="pi pi-list" severity="secondary" size="small" (onClick)="focus.clear()" />
      }

      <app-document-filters [states]="ui.STATE_LABELS" [transfer]="true" (changed)="applyFilters($event)" />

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
              <th>{{ ui.COLUMNS.ORIGIN }}</th>
              <th>{{ ui.COLUMNS.DESTINATION }}</th>
              <th>{{ ui.COLUMNS.STATE }}</th>
              <th>{{ ui.COLUMNS.LINES }}</th>
              <th>{{ ui.COLUMNS.DATE }}</th>
              <th>{{ authorUi.REGISTERED_BY }}</th>
              <th [attr.aria-label]="ui.ACTIONS_ARIA"></th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-t let-expanded="expanded">
            <tr [class.focused-row]="focus.id() === t.id">
              <td>
                <p-button type="button" [pRowToggler]="t" [text]="true" [rounded]="true" size="small"
                  [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" [ariaLabel]="ui.ROW_DETAIL" />
              </td>
              <td><code>{{ t.numeroTransferencia }}</code></td>
              <td>{{ t.tipoLabel }}</td>
              <td><app-bodega-label [id]="t.bodegaOrigenId" /></td>
              <td><app-bodega-label [id]="t.bodegaDestinoId" /></td>
              <td><p-tag [value]="t.estadoLabel" [severity]="t.estadoSeverity" /></td>
              <td>{{ t.lineCount }}</td>
              <td>{{ t.creadoEn | appDayTime }}</td>
              <td><app-usuario-nombre [id]="t.creadoPor" /></td>
              <td class="actions">
                @if (t.canConfirm) {
                  <p-button appRequiereDeshabilitar="inventario.transferencia.confirmar" icon="pi pi-check" [text]="true" [rounded]="true" severity="success" [requiereAyuda]="ui.CONFIRM" [ariaLabel]="ui.CONFIRM"
                    [loading]="t.confirmLoading" [disabled]="t.actionsDisabled" (onClick)="askConfirm(t)" />
                  <p-button *appRequiere="'inventario.transferencia.crear'" icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="ui.EDIT_LINES" [ariaLabel]="ui.EDIT_LINES"
                    [disabled]="t.actionsDisabled" (onClick)="openForm(t)" />
                }
                @if (t.canDispatch) {
                  <p-button *appRequiere="'inventario.transferencia.despachar'" icon="pi pi-send" [text]="true" [rounded]="true" severity="info" [pTooltip]="ui.DISPATCH" [ariaLabel]="ui.DISPATCH"
                    [loading]="t.dispatchLoading" [disabled]="t.actionsDisabled" (onClick)="askDispatch(t.id)" />
                }
                @if (t.canReceive) {
                  <p-button *appRequiere="'inventario.transferencia.recibir'" icon="pi pi-inbox" [text]="true" [rounded]="true" severity="success" [pTooltip]="ui.RECEIVE" [ariaLabel]="ui.RECEIVE"
                    [disabled]="t.actionsDisabled" (onClick)="openReceive(t)" />
                }
                @if (t.canCloseShort) {
                  <p-button appRequiereDeshabilitar="inventario.transferencia.cerrar_forzado" icon="pi pi-lock" [text]="true" [rounded]="true" severity="danger" [requiereAyuda]="ui.CLOSE_SHORT" [ariaLabel]="ui.CLOSE_SHORT"
                    [disabled]="t.actionsDisabled" (onClick)="openShortage(t)" />
                }
                @if (t.canCancel) {
                  <p-button appRequiereDeshabilitar="inventario.transferencia.cancelar" icon="pi pi-times" [text]="true" [rounded]="true" severity="danger" [requiereAyuda]="ui.CANCEL" [ariaLabel]="ui.CANCEL"
                    [loading]="t.cancelLoading" [disabled]="t.actionsDisabled" (onClick)="askCancel(t.id)" />
                }
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="expandedrow" let-t>
            <tr>
              <td></td>
              <td colspan="9">
                <p class="note"><strong>{{ authorUi.REGISTERED_BY }}:</strong>&ngsp;<app-usuario-nombre [id]="t.creadoPor" [detail]="true" /></p>
                @if (t.motivoCierre) {
                  <p class="note"><strong>{{ ui.CLOSED_REASON }}:</strong> {{ t.motivoCierre }}</p>
                  <p class="note"><strong>{{ ui.CLOSED_AT }}:</strong> {{ t.fechaCierre | appDayTime }}
                    · <strong>{{ ui.CLOSED_ADJUSTMENT }}:</strong> <app-document-ref type="AJUSTE" [id]="t.ajusteCierreId" /></p>
                }
                @if (t.fechaDespacho || t.fechaRecepcion) {
                  <p class="note">
                    @if (t.fechaDespacho) { <strong>{{ ui.DISPATCHED_AT }}:</strong> {{ t.fechaDespacho | appDayTime }} }
                    @if (t.fechaRecepcion) { · <strong>{{ ui.RECEIVED_AT }}:</strong> {{ t.fechaRecepcion | appDayTime }} }
                  </p>
                }
                @if (t.comentarios) { <p class="note"><strong>{{ form.COMMENTS }}:</strong> {{ t.comentarios }}</p> }
                <table class="lines-table">
                  <thead>
                    <tr>
                      <th>{{ form.PRODUCT }}</th>
                      <th class="num">{{ ui.LINE_QUANTITIES }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (l of t.lineas; track l.id) {
                      <tr>
                        <td><app-producto-label [id]="l.productoId" /></td>
                        <td class="num">{{ l.cantidadSolicitada }} / {{ l.cantidadDespachada ?? emptyValue }} / {{ l.cantidadRecibida ?? emptyValue }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="10" class="empty-msg">{{ emptyText() }}</td></tr>
          </ng-template>
        </p-table>
      }

        <app-transferencia-form-dialog [(visible)]="formVisible" [editing]="editing()" (created)="onCreated()" (updated)="onEdited($event)" />
        <app-transferencia-confirm-dialog [(visible)]="confirmVisible" [transferencia]="confirming()" (confirmed)="confirmTransfer($event.id, $event.reserve)" />
        <app-transferencia-receive-dialog [(visible)]="receiveVisible" [transferencia]="receiving()" (received)="onReceived($event)" />
        <app-transferencia-shortage-dialog [(visible)]="shortageVisible" [transferencia]="shortage()" (closed)="onClosedShort($event)" />
        <p-confirmdialog />
    </section>
  `,
  styles: [`
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .actions { white-space: nowrap; }
    .note { margin: 0.25rem 0.75rem; overflow-wrap: anywhere; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem; }
    .lines-table .num { text-align: right; }
  `]
})
export class TransferenciasPageComponent implements OnInit {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly transferenciaService = inject(TransferenciaService);
  private readonly confirmation = inject(ConfirmationService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = INVENTARIO_UI.TRANSFERENCIAS;
  readonly form = INVENTARIO_UI.FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly pageSize = PAGE_SIZE;
  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  private readonly requests = new Subject<number>();
  readonly formVisible = signal(false);
  readonly editing = signal<TransferenciaResponse | null>(null);
  readonly confirmVisible = signal(false);
  readonly confirming = signal<TransferenciaResponse | null>(null);
  readonly receiveVisible = signal(false);
  readonly shortageVisible = signal(false);
  readonly shortage = signal<TransferenciaResponse | null>(null);
  readonly receiving = signal<TransferenciaResponse | null>(null);
  readonly datos = signal<PaginaResponse<TransferenciaResponse>>({
    contenido: [], pagina: 0, tamanio: PAGE_SIZE, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly focus = focusedDocument(id => this.transferenciaService.obtenerPorId(id));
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
  readonly active = signal<{ id: number; type: TransferAction } | null>(null);

  readonly rows = computed<TransferenciaRow[]>(() => {
    const active = this.active();
    const busy = this.cargando() || active !== null;
    return this.source().map(item => {
      const state = item.estadoCodigo;
      // A transfer is run from its origin and received at its destination.
      const origin = this.warehouses.canOperate(item.bodegaOrigenId);
      const destination = this.warehouses.canOperate(item.bodegaDestinoId);
      const is = (type: TransferAction) => active?.id === item.id && active.type === type;
      return {
        ...item,
        estadoSeverity: SEVERITY[state] ?? 'secondary',
        estadoLabel: this.ui.STATE_LABELS[state] ?? state,
        tipoLabel: this.ui.TYPE_LABELS[item.tipoTransferencia] ?? item.tipoTransferencia,
        lineCount: item.lineas?.length ?? 0,
        canConfirm: origin && state === 'BORRADOR',
        canDispatch: origin && state === 'CONFIRMADO',
        canReceive: destination && (state === 'EN_TRANSITO' || state === 'RECIBIDO_PARCIAL'),
        canCancel: origin && (state === 'BORRADOR' || state === 'CONFIRMADO'),
        canCloseShort: origin && (state === 'EN_TRANSITO' || state === 'RECIBIDO_PARCIAL'),
        confirmLoading: is('confirm'),
        dispatchLoading: is('dispatch'),
        cancelLoading: is('cancel'),
        actionsDisabled: busy,
      };
    });
  });

  constructor() {
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.transferenciaService.listar(pagina, PAGE_SIZE, this.filters()).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_TRANSFERENCIAS));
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

  onReceived(updated: TransferenciaResponse): void {
    this.replace(updated);
    this.feedback.set({ severity: 'success', text: this.ui.RECEIVE_SUCCESS });
  }

  openReceive(transfer: TransferenciaResponse): void {
    this.receiving.set(transfer);
    this.receiveVisible.set(true);
  }

  openShortage(transfer: TransferenciaResponse): void {
    this.feedback.set(null);
    this.shortage.set(transfer);
    this.shortageVisible.set(true);
  }

  onClosedShort(updated: TransferenciaResponse): void {
    this.replace(updated);
    this.feedback.set({ severity: 'success', text: this.ui.CLOSE_SHORT_SUCCESS(updated.numeroTransferencia) });
  }

  openForm(transfer: TransferenciaResponse | null = null): void {
    this.feedback.set(null);
    this.editing.set(transfer);
    this.formVisible.set(true);
  }

  onEdited(updated: TransferenciaResponse): void {
    this.replace(updated);
    this.feedback.set({ severity: 'success', text: this.ui.UPDATED });
  }

  askConfirm(transfer: TransferenciaResponse): void {
    this.confirming.set(transfer);
    this.confirmVisible.set(true);
  }

  confirmTransfer(id: number, reserve?: boolean): void {
    this.run(id, 'confirm', this.transferenciaService.confirmar(id, reserve), this.ui.CONFIRM_SUCCESS, this.ui.CONFIRM_ERROR);
  }

  askDispatch(id: number): void {
    this.confirm(this.ui.DISPATCH_CONFIRM_HEADER, this.ui.DISPATCH_CONFIRM, () =>
      this.run(id, 'dispatch', this.transferenciaService.despachar(id), this.ui.DISPATCH_SUCCESS, this.ui.DISPATCH_ERROR));
  }

  askCancel(id: number): void {
    this.confirm(this.ui.CANCEL_CONFIRM_HEADER, this.ui.CANCEL_CONFIRM, () =>
      this.run(id, 'cancel', this.transferenciaService.cancelar(id), this.ui.CANCEL_SUCCESS, this.ui.CANCEL_ERROR));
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

  private run(id: number, type: TransferAction, request: Observable<TransferenciaResponse>, success: string, failure: string): void {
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

  private replace(updated: TransferenciaResponse): void {
    this.datos.update(data => ({ ...data, contenido: data.contenido.map(item => item.id === updated.id ? updated : item) }));
    this.focus.replace(updated);
  }
}
