import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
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
import { AdjuntarDocumentoDialogComponent, MovimientoSinDocumento } from '@shared/components/documento-respaldo/adjuntar-documento-dialog.component';
import { ConteoFisicoService, WarehouseCacheService } from '@core/services';
import { ConteoFisicoResponse, PaginaResponse, DocumentFilters } from '@core/models';
import { ConteoDetailDialogComponent } from './conteo-detail-dialog.component';
import { countersOf } from './conteo-counters';
import { ConteoFormDialogComponent, CountScopePreset } from './conteo-form-dialog.component';
import { ActivatedRoute, Router } from '@angular/router';
import { parseScope } from '@features/inventario/existencias/scope-view';
import { DocumentFiltersComponent } from '../document-filters/document-filters.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective, RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

type TagSeverity = 'success' | 'danger' | 'info';
type ConteoAction = 'apply' | 'cancel';
type Feedback = { severity: 'success' | 'error'; text: string };

type ConteoRow = ConteoFisicoResponse & {
  estadoSeverity: TagSeverity;
  estadoLabel: string;
  lineCount: number;
  counted: number;
  inProgress: boolean;
  applyLoading: boolean;
  cancelLoading: boolean;
  actionsDisabled: boolean;
  countedByMe: boolean;
  counters: number[];
};

const PAGE_SIZE = 20;
const SEVERITY: Record<string, TagSeverity> = { APLICADO: 'success', CANCELADO: 'danger' };

@Component({
  selector: 'app-conteos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, RequiereDeshabilitarDirective, DayTimePipe, LoadErrorComponent, UsuarioNombreComponent, DocumentFiltersComponent, AdjuntarDocumentoDialogComponent, BodegaLabelComponent, DocumentRefComponent,
    TableModule, ButtonModule, ConfirmDialogModule, TagModule, MessageModule, TooltipModule,
    ConteoFormDialogComponent, ConteoDetailDialogComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'inventario.conteo.crear'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="openForm()" />
    </div>
    <section class="surface-panel">

      @if (error()) {
        <app-load-error [message]="error()!" (retry)="cargar(currentPage())" />
      }
      @if (warehouses.bodegasFailed()) {
        <app-load-error severity="warn" [message]="warehouseUi.BODEGAS_ERROR" (retry)="warehouses.loadBodegas(true)" />
      }
      @if (focus.error()) {
        <p-message severity="error" [text]="focus.error()!" />
      }
      @if (feedback()) {
        <p-message [severity]="feedback()!.severity" [text]="feedback()!.text" />
      }

      <app-document-filters [states]="ui.STATE_LABELS" (changed)="applyFilters($event)" />

      @if (!error()) {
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
              <th>{{ ui.COLUMNS.NUMBER }}</th>
              <th>{{ ui.COLUMNS.BODEGA }}</th>
              <th>{{ ui.COLUMNS.STATE }}</th>
              <th>{{ ui.COLUMNS.LINES }}</th>
              <th>{{ ui.COLUMNS.ADJUSTMENT }}</th>
              <th>{{ ui.COLUMNS.DATE }}</th>
              <th>{{ authorUi.REGISTERED_BY }}</th>
              <th [attr.aria-label]="ui.ACTIONS_ARIA"></th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-c>
            <tr>
              <td><code>{{ c.numeroConteo }}</code></td>
              <td><app-bodega-label [id]="c.bodegaId" /></td>
              <td>
                <p-tag [value]="c.estadoLabel" [severity]="c.estadoSeverity" />
                @if (c.ciego) { <p-tag [value]="ui.BLIND_TAG" severity="info" /> }
              </td>
              <td>{{ c.alcanceTipo && c.inProgress ? c.counted + ' / ' + c.lineCount : c.lineCount }}</td>
              <td><app-document-ref [type]="c.ajusteGeneradoId ? 'AJUSTE' : null" [id]="c.ajusteGeneradoId" /></td>
              <td>{{ c.fechaConteo | appDayTime }}</td>
              <td><app-usuario-nombre [id]="c.creadoPor" /></td>
              <td class="actions">
                <p-button [icon]="c.inProgress ? 'pi pi-list-check' : 'pi pi-eye'" [text]="true" [rounded]="true" severity="info"
                  [pTooltip]="c.inProgress ? ui.COUNT : ui.VIEW" [ariaLabel]="c.inProgress ? ui.COUNT : ui.VIEW" (onClick)="openDetail(c)" />
                @if (c.estado === 'APLICADO') {
                  <p-button *appRequiere="'inventario.registro_control.adjuntar'" icon="pi pi-paperclip" [text]="true" [rounded]="true" severity="secondary" [pTooltip]="respaldoUi.ATTACH"
                  [ariaLabel]="respaldoUi.ATTACH" (onClick)="askAttach(c)" />
                }
                @if (c.inProgress) {
                  <p-button appRequiereDeshabilitar="inventario.conteo.aplicar" icon="pi pi-check" [text]="true" [rounded]="true" severity="success" [requiereAyuda]="ui.APPLY" [ariaLabel]="ui.APPLY"
                    [loading]="c.applyLoading" [disabled]="c.actionsDisabled || c.countedByMe" (onClick)="askApply(c.id)" />
                  <p-button appRequiereDeshabilitar="inventario.conteo.cancelar" icon="pi pi-times" [text]="true" [rounded]="true" severity="danger" [requiereAyuda]="ui.CANCEL" [ariaLabel]="ui.CANCEL"
                    [loading]="c.cancelLoading" [disabled]="c.actionsDisabled" (onClick)="askCancel(c.id)" />
                  @if (c.countedByMe) { <small class="own-count">{{ ui.APPLY_BLOCKED }}</small> }
                  @if (c.counters.length) {
                    <small class="own-count">{{ ui.COUNTED_BY }}:
                      @for (id of c.counters; track id; let last = $last) { <app-usuario-nombre [id]="id" />@if (!last) {, } }
                    </small>
                  }
                }
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="8" class="empty-msg">{{ emptyText() }}</td></tr>
          </ng-template>
        </p-table>
      }

        <app-conteo-form-dialog [(visible)]="formVisible" [preset]="preset()" (created)="onCreated($event)" />
        <app-conteo-detail-dialog [visible]="detailVisible()" (visibleChange)="onDetailVisibleChange($event)" [conteo]="detail()" (updated)="onUpdated($event)" />
        <app-adjuntar-documento-dialog [(visible)]="attachVisible" [movement]="attaching()" (attached)="onAttached($event)" />
        <p-confirmdialog />
    </section>
  `,
  styles: [`
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .actions { white-space: nowrap; }
    .own-count { display: block; max-width: 16rem; white-space: normal; color: var(--p-text-muted-color); }
  `]
})
export class ConteosPageComponent implements OnInit {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly conteoService = inject(ConteoFisicoService);
  private readonly confirmation = inject(ConfirmationService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = INVENTARIO_UI.CONTEOS;
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly pageSize = PAGE_SIZE;
  private readonly requests = new Subject<number>();
  readonly formVisible = signal(false);
  readonly preset = signal<CountScopePreset | null>(null);
  readonly detailVisible = signal(false);
  readonly focus = focusedDocument(id => this.conteoService.obtenerPorId(id));
  readonly detail = signal<ConteoFisicoResponse | null>(null);
  readonly datos = signal<PaginaResponse<ConteoFisicoResponse>>({
    contenido: [], pagina: 0, tamanio: PAGE_SIZE, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true
  });
  readonly filters = signal<DocumentFilters>({});
  readonly emptyText = computed(() =>
    Object.values(this.filters()).some(v => v !== undefined) ? DOCUMENT_FILTERS_UI.EMPTY : this.ui.EMPTY);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly currentPage = signal(0);
  readonly feedback = signal<Feedback | null>(null);
  readonly attachVisible = signal(false);
  readonly attaching = signal<MovimientoSinDocumento | null>(null);
  readonly respaldoUi = RESPALDO_UI;
  readonly active = signal<{ id: number; type: ConteoAction } | null>(null);

  readonly rows = computed<ConteoRow[]>(() => {
    const active = this.active();
    return this.datos().contenido.map(item => ({
      ...item,
      estadoSeverity: SEVERITY[item.estado] ?? 'info',
      estadoLabel: this.ui.STATE_LABELS[item.estado] ?? item.estado,
      lineCount: item.lineas?.length ?? 0,
      counted: item.lineas?.filter(l => l.cantidadContada != null).length ?? 0,
      inProgress: item.estado === 'EN_PROGRESO',
      // The server only separates counter and approver on counts loaded by scope (INV-048).
      countedByMe: !!item.alcanceTipo && item.lineas.some(line => line.contadoPorMi),
      // Who counted only matters while someone else still has to apply it.
      counters: item.alcanceTipo && item.estado === 'EN_PROGRESO' ? countersOf(item) : [],
      applyLoading: active?.id === item.id && active.type === 'apply',
      cancelLoading: active?.id === item.id && active.type === 'cancel',
      actionsDisabled: this.cargando() || active !== null,
    }));
  });

  constructor() {
    this.openFromLink();
    effect(() => {
      const focused = this.focus.document();
      if (focused) untracked(() => this.openDetail(focused));
    });
    this.requests.pipe(
      tap(page => {
        this.cargando.set(true);
        this.error.set(null);
        this.currentPage.set(page);
      }),
      switchMap(pagina => this.conteoService.listar(pagina, PAGE_SIZE, this.filters()).pipe(catchError(err => {
        this.error.set(inventarioErrorMessage(err, UI_MESSAGES.LOAD_CONTEOS));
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

  openForm(preset: CountScopePreset | null = null): void {
    this.preset.set(preset);
    this.formVisible.set(true);
  }

  // «Contar aquí» arrives as ?alcance=ESTANTE&alcanceId=4; the address is cleaned so a reload does not reopen it.
  private openFromLink(): void {
    const route = inject(ActivatedRoute);
    const router = inject(Router);
    const params = route.snapshot?.queryParamMap;
    const scope = parseScope(params?.get('alcance') ?? null, params?.get('alcanceId') ?? null);
    if (!scope) return;
    this.openForm(scope);
    void router.navigate([], { queryParams: { alcance: null, alcanceId: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  applyFilters(filters: DocumentFilters): void {
    this.filters.set(filters);
    this.focus.clear();
    this.cargar(0);
  }

  cargar(pagina = 0): void {
    this.requests.next(pagina);
  }

  onCreated(conteo: ConteoFisicoResponse): void {
    this.feedback.set({ severity: 'success', text: this.ui.CREATED });
    this.cargar(0);
    this.openDetail(conteo);
  }

  onUpdated(conteo: ConteoFisicoResponse): void {
    this.replace(conteo);
  }

  onDetailVisibleChange(visible: boolean): void {
    this.detailVisible.set(visible);
    if (!visible && this.focus.id() !== null) this.focus.clear();
  }

  openDetail(conteo: ConteoFisicoResponse): void {
    this.detail.set(conteo);
    this.detailVisible.set(true);
  }

  askApply(id: number): void {
    this.confirm(this.ui.APPLY_CONFIRM_HEADER, this.ui.APPLY_CONFIRM, () =>
      this.run(id, 'apply', this.conteoService.aplicar(id), this.ui.APPLY_SUCCESS, this.ui.APPLY_ERROR));
  }

  askCancel(id: number): void {
    this.confirm(this.ui.CANCEL_CONFIRM_HEADER, this.ui.CANCEL_CONFIRM, () =>
      this.run(id, 'cancel', this.conteoService.cancelar(id), this.ui.CANCEL_SUCCESS, this.ui.CANCEL_ERROR));
  }

  askAttach(item: ConteoFisicoResponse): void {
    this.attaching.set({ tipo: 'CONTEO_FISICO', id: item.id, numero: item.numeroConteo });
    this.attachVisible.set(true);
  }

  onAttached(movement: MovimientoSinDocumento): void {
    this.feedback.set({ severity: 'success', text: this.respaldoUi.ATTACH_SUCCESS(movement.numero) });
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

  private run(id: number, type: ConteoAction, request: Observable<ConteoFisicoResponse>, success: string, failure: string): void {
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
        this.cargar(this.currentPage());
      },
    });
  }

  private replace(updated: ConteoFisicoResponse): void {
    this.datos.update(data => ({ ...data, contenido: data.contenido.map(item => item.id === updated.id ? updated : item) }));
    if (this.detail()?.id === updated.id) this.detail.set(updated);
  }
}
