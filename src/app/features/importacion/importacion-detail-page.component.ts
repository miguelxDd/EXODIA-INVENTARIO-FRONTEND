import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { Observable, Subscription } from 'rxjs';
import { FILA_ESTADO_LABELS, IMPORTACION_TIPO_LABELS, IMPORTACION_UI } from '@core/constants';
import { EstadoFila, FilaImportacion, Importacion } from '@core/models';
import type { AccionCodigo } from '@core/constants/acciones.generated';
import { IMPORTACION_LOTE, ImportacionService, SessionService } from '@core/services';
import { ImportacionEstadoTagComponent } from './importacion-estado-tag.component';
import { UiError, downloadBlob, formatBytes, processedCount } from './importacion-utils';
import { forbiddenText } from '@core/utils/api-error';

const ROWS_PAGE_SIZE = 25;
const CREATES: Partial<Record<Importacion['tipo'], AccionCodigo>> = {
  PRODUCTOS: 'catalogo.producto.crear',
  TERCEROS: 'catalogo.tercero.crear',
};

@Component({
  selector: 'app-importacion-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [ProductoLabelComponent, TerceroLabelComponent, BodegaLabelComponent, 
    ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, ProgressBarModule,
    ProgressSpinnerModule, SelectModule, TableModule, ToastModule, DatePipe, DecimalPipe, ImportacionEstadoTagComponent,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    @if (loading()) {
      <div class="loading-center"><p-progress-spinner strokeWidth="4" styleClass="w-3rem h-3rem" /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadImport()" />
        <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/importacion/historial" />
      </div>
    } @else if (data(); as imp) {
      <div class="page-header">
        <div>
          <h1>{{ ui.TITLE(typeLabels[imp.tipo]) }} <app-importacion-estado-tag [estado]="imp.estado" /></h1>
          <p>
            {{ typeLabels[imp.tipo] }} · {{ imp.nombreArchivo }} · {{ imp.formato }} · {{ size(imp.tamanoBytes) }}
            · {{ imp.creadoEn | date: 'dd/MM/yyyy HH:mm' }}
          </p>
        </div>
        <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [outlined]="true" routerLink="/importacion/historial" />
      </div>

      <div class="messages">
        @if (requiredAction(); as action) {
          <p-message [severity]="session.can(action) ? 'info' : 'warn'" [text]="session.can(action) ? ui.CREATE_NOTE : ui.CREATE_WARN" />
        }
        @if (imp.repetidaDe) {
          <div class="inline">
            <p-message severity="warn" [text]="ui.REPEATED" />
            <p-button [label]="ui.REPEATED_OPEN" icon="pi pi-external-link" severity="secondary" [text]="true"
              [routerLink]="['/importacion', imp.repetidaDe]" />
          </div>
        }
        @for (warning of imp.advertencias; track warning) {
          <p-message severity="warn" [text]="warning" />
        }
        @if (imp.progreso.invalidas > 0 && canProcess()) {
          <p-message severity="info" [text]="ui.INVALID_NOTE" />
        }
      </div>

      <section class="stats" [attr.aria-label]="ui.PROGRESS_LABEL">
        <div class="stat"><span>{{ ui.STATS.TOTAL }}</span><strong>{{ imp.progreso.total | number }}</strong></div>
        <div class="stat"><span>{{ ui.STATS.READY }}</span><strong>{{ imp.progreso.validas + imp.progreso.enProceso | number }}</strong></div>
        <div class="stat"><span>{{ ui.STATS.PROCESSED }}</span><strong>{{ imp.progreso.procesadas | number }}</strong></div>
        <div class="stat" [class.bad]="imp.progreso.fallidas > 0"><span>{{ ui.STATS.FAILED }}</span><strong>{{ imp.progreso.fallidas | number }}</strong></div>
        <div class="stat"><span>{{ ui.STATS.SKIPPED }}</span><strong>{{ imp.progreso.omitidas | number }}</strong></div>
        <div class="stat" [class.bad]="imp.progreso.invalidas > 0"><span>{{ ui.STATS.INVALID }}</span><strong>{{ imp.progreso.invalidas | number }}</strong></div>
      </section>

      <section class="run" aria-live="polite">
        <p-progressbar [value]="percent()" [attr.aria-label]="ui.PROGRESS_LABEL" />
        <p class="status">
          @if (running()) { {{ pauseRequested() ? ui.PAUSING : ui.RUNNING }} }
          @else if (destDown()) { {{ ui.DEST_DOWN }} }
          @else if (runError()) { {{ runError() }} }
          @else if (paused()) { {{ ui.PAUSED }} }
          @else if (noRows()) { {{ ui.NO_ROWS }} }
          @else if (imp.estado === 'CANCELADA') { {{ ui.CANCELLED }} }
          @else if (imp.estado === 'COMPLETADA') { {{ imp.progreso.fallidas > 0 ? ui.DONE_WITH_FAILS : ui.DONE }} }
        </p>
        <div class="actions">
          @if (running()) {
            <p-button [label]="ui.PAUSE" icon="pi pi-pause" severity="secondary" [disabled]="pauseRequested()" (onClick)="pause()" />
          } @else if (canProcess()) {
            <p-button [label]="started() || paused() || destDown() ? ui.RESUME : ui.PROCESS"
              [icon]="started() || paused() || destDown() ? 'pi pi-play' : 'pi pi-bolt'" (onClick)="start()" />
          }
          @if (canRetry()) {
            <p-button [label]="ui.RETRY_FAILED" icon="pi pi-replay" severity="secondary" [outlined]="true"
              [loading]="acting()" (onClick)="retryFailed()" />
          }
          @if (imp.progreso.invalidas + imp.progreso.fallidas > 0) {
            <p-button [label]="ui.ERRORS_CSV" icon="pi pi-download" severity="secondary" [outlined]="true"
              [loading]="downloading()" (onClick)="downloadErrors()" />
          }
          @if (canCancel()) {
            <p-button [label]="ui.CANCEL_IMPORT" icon="pi pi-times" severity="danger" [text]="true" (onClick)="confirmCancel()" />
          }
        </div>
      </section>

      <section class="rows">
        <div class="rows-head">
          <h2>{{ ui.ROWS_TITLE }}</h2>
          <p-select [options]="stateOptions" [formControl]="rowState" optionLabel="label" optionValue="value"
            [placeholder]="ui.FILTER_STATE_ALL" [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
        </div>
        @if (rowsError()) {
          <div class="note" role="alert">
            <p-message severity="error" [text]="rowsError()!" />
            <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadRows()" />
          </div>
        }
        <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="rowsPageSize"
          [first]="first()" [totalRecords]="rowsTotal()" [loading]="rowsLoading()" [scrollable]="true"
          styleClass="p-datatable-sm" currentPageReportTemplate="{first} - {last} de {totalRecords}"
          [showCurrentPageReport]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.COLUMNS.ROW }}</th>
              <th>{{ ui.COLUMNS.STATE }}</th>
              <th>{{ ui.COLUMNS.DATA }}</th>
              <th>{{ ui.COLUMNS.ERRORS }}</th>
              <th>{{ ui.COLUMNS.DEST }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><strong>{{ row.numero }}</strong></td>
              <td><app-importacion-estado-tag [estado]="row.estado" [row]="true" /></td>
              <td class="data-cell" [title]="summary(row)">{{ summary(row) }}</td>
              <td class="msg-cell">
                @for (error of row.errores; track $index) { <div class="err">{{ error }}</div> }
              </td>
              <td class="msg-cell">
                @if (row.mensajeDestino) { <div>{{ row.mensajeDestino }}</div> }
                @if (row.idDestino) {
                  <small class="muted">{{ ui.CREATED }}
                    @switch (imp.tipo) {
                      @case ('PRODUCTOS') { <app-producto-label [id]="row.idDestino" /> }
                      @case ('TERCEROS') { <app-tercero-label [id]="row.idDestino" /> }
                      @case ('BODEGAS') { <app-bodega-label [id]="row.idDestino" /> }
                    }
                  </small>
                }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage>
            <tr><td colspan="5" class="empty-msg">
              @if (!rowsError()) { <strong>{{ ui.ROWS_EMPTY }}</strong><br />{{ ui.ROWS_EMPTY_HINT }} }
            </td></tr>
          </ng-template>
        </p-table>
      </section>
    }
  `,
  styles: `
    h1 { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    h2 { margin: 0; font-size: 1.15rem; }
    .messages { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 1rem; }
    .inline, .note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: 0.75rem; margin-bottom: 1rem; }
    .stat { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.75rem 1rem; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); background: var(--p-content-background); }
    .stat span { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .stat strong { font-size: 1.4rem; }
    .stat.bad strong { color: var(--p-red-500); }
    .run { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1.5rem; }
    .status { margin: 0; min-height: 1.5rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .rows-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem; }
    .data-cell { max-width: 22rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .msg-cell { min-width: 14rem; max-width: 26rem; }
    .err { color: var(--p-red-500); }
    .muted { color: var(--p-text-muted-color); }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
  `,
})
export class ImportacionDetailPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly importaciones = inject(ImportacionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly importId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly session = inject(SessionService);

  readonly ui = IMPORTACION_UI.DETAIL;
  readonly common = IMPORTACION_UI.COMMON;
  readonly typeLabels = IMPORTACION_TIPO_LABELS;
  readonly rowsPageSize = ROWS_PAGE_SIZE;
  readonly size = formatBytes;
  readonly stateOptions = (Object.keys(FILA_ESTADO_LABELS) as EstadoFila[])
    .map(value => ({ value, label: FILA_ESTADO_LABELS[value] }));

  readonly rowState = new FormControl<EstadoFila | null>(null);

  readonly data = signal<Importacion | null>(null);
  readonly requiredAction = computed(() => {
    const type = this.data()?.tipo;
    return type ? CREATES[type] : undefined;
  });
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly running = signal(false);
  readonly pauseRequested = signal(false);
  readonly paused = signal(false);
  readonly destDown = signal(false);
  readonly noRows = signal(false);
  readonly runError = signal<string | null>(null);
  readonly acting = signal(false);
  readonly downloading = signal(false);

  readonly rows = signal<FilaImportacion[]>([]);
  readonly rowsTotal = signal(0);
  readonly first = signal(0);
  readonly rowsLoading = signal(false);
  readonly rowsError = signal<string | null>(null);

  readonly percent = computed(() => {
    const p = this.data()?.progreso;
    if (!p) { return 0; }
    const processable = p.total - p.invalidas;
    return processable > 0 ? Math.min(100, Math.round((processedCount(p) / processable) * 100)) : 100;
  });
  readonly started = computed(() => { const p = this.data()?.progreso; return !!p && processedCount(p) > 0; });
  readonly canProcess = computed(() => {
    const imp = this.data();
    return !!imp && (imp.estado === 'VALIDADA' || imp.estado === 'PROCESANDO') && imp.progreso.validas + imp.progreso.enProceso > 0;
  });
  readonly canRetry = computed(() => {
    const imp = this.data();
    return !!imp && imp.estado !== 'CANCELADA' && imp.progreso.fallidas > 0 && !this.running();
  });
  readonly canCancel = computed(() => {
    const imp = this.data();
    return !!imp && (imp.estado === 'VALIDADA' || imp.estado === 'PROCESANDO') && !this.running();
  });

  private runRequest?: Subscription;
  private rowsRequest?: Subscription;

  constructor() {
    this.rowState.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => { this.first.set(0); this.loadRows(); });
    this.loadImport();
  }

  summary(row: FilaImportacion): string {
    return Object.entries(row.datos).filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`).join(' · ');
  }

  loadImport(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.importaciones.obtener(this.importId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: imp => {
        this.data.set(imp);
        this.loading.set(false);
        this.rowState.setValue(imp.progreso.invalidas > 0 ? 'INVALIDA' : null, { emitEvent: false });
        this.loadRows();
      },
      error: (err: UiError) => {
        this.loadError.set(err.status === 404 ? this.ui.NOT_FOUND : err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT)
          : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    if (this.data()) { this.loadRows(); }
  }

  loadRows(): void {
    this.rowsRequest?.unsubscribe();
    this.rowsLoading.set(true);
    this.rowsError.set(null);
    this.rowsRequest = this.importaciones
      .filas(this.importId, this.rowState.value, Math.floor(this.first() / ROWS_PAGE_SIZE), ROWS_PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => { this.rows.set(page.contenido); this.rowsTotal.set(page.total); this.rowsLoading.set(false); },
        error: (err: UiError) => {
          this.rows.set([]);
          this.rowsTotal.set(0);
          this.rowsError.set(err.userMessage ?? this.ui.ROWS_ERROR);
          this.rowsLoading.set(false);
        },
      });
  }

  start(): void {
    this.running.set(true);
    this.pauseRequested.set(false);
    this.paused.set(false);
    this.destDown.set(false);
    this.noRows.set(false);
    this.runError.set(null);
    this.step();
  }

  pause(): void { this.pauseRequested.set(true); }

  private step(): void {
    this.runRequest = this.importaciones.procesar(this.importId, IMPORTACION_LOTE)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: lote => {
          this.data.set(lote.importacion);
          if (lote.destinoNoDisponible) { this.stop(() => this.destDown.set(true)); }
          else if (lote.reclamadas === 0 || lote.importacion.estado !== 'PROCESANDO' && lote.importacion.estado !== 'VALIDADA') {
            const stalled = lote.reclamadas === 0 && this.canProcess();
            this.stop(() => this.noRows.set(stalled));
          } else if (this.pauseRequested()) { this.stop(() => this.paused.set(true)); }
          else { this.step(); }
        },
        error: (err: UiError) => {
          this.stop(() => this.runError.set(this.actionMessage(err, this.ui.RUN_ERROR)));
          if (err.status === 409) { this.reloadAfterConflict(); }
        },
      });
  }

  private stop(after: () => void): void {
    this.running.set(false);
    this.pauseRequested.set(false);
    after();
    this.loadRows();
  }

  retryFailed(): void {
    this.act(this.importaciones.reintentar(this.importId), this.ui.RETRY_DONE);
  }

  confirmCancel(): void {
    this.confirm.confirm({
      header: this.ui.CANCEL_IMPORT,
      message: this.ui.CONFIRM_CANCEL,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CANCEL_IMPORT,
      acceptButtonProps: { severity: 'danger' },
      rejectLabel: this.ui.CONFIRM_KEEP,
      accept: () => this.act(this.importaciones.cancelar(this.importId), this.ui.CANCELLED_OK),
    });
  }

  downloadErrors(): void {
    this.downloading.set(true);
    this.importaciones.informeErrores(this.importId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { downloadBlob(blob, `errores-importacion-${this.importId}.csv`); this.downloading.set(false); },
      error: () => { this.downloading.set(false); this.toast('error', this.ui.ERRORS_CSV_ERROR); },
    });
  }

  private act(request: Observable<Importacion>, success: string): void {
    this.acting.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: imp => {
        this.data.set(imp);
        this.acting.set(false);
        this.paused.set(false);
        this.destDown.set(false);
        this.runError.set(null);
        this.toast('success', success);
        this.loadImport();
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.toast('error', this.actionMessage(err, this.ui.ACTION_ERROR));
        if (err.status === 409) { this.reloadAfterConflict(); }
      },
    });
  }

  private reloadAfterConflict(): void {
    this.importaciones.obtener(this.importId).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: imp => { this.data.set(imp); this.loadRows(); } });
  }

  private actionMessage(err: UiError, fallback: string): string {
    if (err.status === 403) { return forbiddenText(err, this.common.FORBIDDEN_HINT); }
    if (err.status === 409) { return this.ui.CONFLICT; }
    return err.userMessage ?? fallback;
  }

  private toast(severity: 'success' | 'error', detail: string): void {
    this.messages.add({ severity, detail, life: severity === 'error' ? 8000 : 4000 });
  }
}
