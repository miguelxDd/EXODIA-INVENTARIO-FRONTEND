import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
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
import { INVENTARIO_UI, UI_MESSAGES } from '@core/constants';
import { focusedDocument } from '@core/utils/focused-document';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { PickingService, WarehouseCacheService } from '@core/services';
import { OrdenPickingResponse, PaginaResponse } from '@core/models';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { PickingFormDialogComponent } from './picking-form-dialog.component';

type TagSeverity = 'success' | 'danger' | 'info' | 'warn';
type PickingAction = 'execute' | 'cancel';
type Feedback = { severity: 'success' | 'error'; text: string };

type PickingRow = OrdenPickingResponse & {
  estadoSeverity: TagSeverity;
  estadoLabel: string;
  tipoLabel: string;
  lineCount: number;
  canAct: boolean;
  executeLoading: boolean;
  cancelLoading: boolean;
  actionsDisabled: boolean;
};

const PAGE_SIZE = 20;
const SEVERITY: Record<string, TagSeverity> = { COMPLETADO: 'success', CANCELADO: 'danger', EN_PROCESO: 'warn' };

@Component({
  selector: 'app-picking-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BodegaLabelComponent, DocumentRefComponent, DatePipe, TableModule, ButtonModule, ConfirmDialogModule, TagModule, MessageModule, TooltipModule, ProductoLabelComponent, PickingFormDialogComponent],
  providers: [ConfirmationService],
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
    @if (warehouses.bodegasFailed()) {
      <p-message severity="warn" [text]="warehouseUi.BODEGAS_ERROR" />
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
            <td>{{ p.creadoEn | date:'short' }}</td>
            <td class="actions">
              @if (p.canAct) {
                <p-button icon="pi pi-play" [text]="true" [rounded]="true" severity="success" [pTooltip]="ui.EXECUTE" [ariaLabel]="ui.EXECUTE"
                  [loading]="p.executeLoading" [disabled]="p.actionsDisabled" (onClick)="askExecute(p.id)" />
                <p-button icon="pi pi-times" [text]="true" [rounded]="true" severity="danger" [pTooltip]="ui.CANCEL" [ariaLabel]="ui.CANCEL"
                  [loading]="p.cancelLoading" [disabled]="p.actionsDisabled" (onClick)="askCancel(p.id)" />
              }
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="expandedrow" let-p>
          <tr>
            <td></td>
            <td colspan="8">
              <table class="lines-table">
                <thead>
                  <tr>
                    <th>{{ ui.LINE_COLUMNS.PRODUCT }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.REQUESTED }}</th>
                    <th class="num">{{ ui.LINE_COLUMNS.PICKED }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of p.lineas; track l.id) {
                    <tr>
                      <td><app-producto-label [id]="l.productoId" /></td>
                      <td class="num">{{ l.cantidadSolicitada }}</td>
                      <td class="num">{{ l.cantidadPickeada ?? emptyValue }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="9" class="empty-msg">{{ ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>

      <app-picking-form-dialog [(visible)]="formVisible" (created)="onCreated()" />
      <p-confirmdialog />
  `,
  styles: [`
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .actions { white-space: nowrap; }
    .lines-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .lines-table th, .lines-table td { text-align: left; padding: 0.25rem 0.75rem; }
    .lines-table .num { text-align: right; }
  `]
})
export class PickingPageComponent implements OnInit {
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
      switchMap(pagina => this.pickingService.listar(pagina, PAGE_SIZE).pipe(catchError(err => {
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

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onCreated(): void {
    this.feedback.set({ severity: 'success', text: this.ui.CREATED });
    this.cargar(0);
  }

  askExecute(id: number): void {
    this.confirm(this.ui.EXECUTE_CONFIRM_HEADER, this.ui.EXECUTE_CONFIRM, () =>
      this.run(id, 'execute', this.pickingService.ejecutar(id), this.ui.EXECUTE_SUCCESS, this.ui.EXECUTE_ERROR));
  }

  askCancel(id: number): void {
    this.confirm(this.ui.CANCEL_CONFIRM_HEADER, this.ui.CANCEL_CONFIRM, () =>
      this.run(id, 'cancel', this.pickingService.cancelar(id), this.ui.CANCEL_SUCCESS, this.ui.CANCEL_ERROR));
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
        this.datos.update(data => ({ ...data, contenido: data.contenido.map(item => item.id === updated.id ? updated : item) }));
        this.focus.replace(updated);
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
