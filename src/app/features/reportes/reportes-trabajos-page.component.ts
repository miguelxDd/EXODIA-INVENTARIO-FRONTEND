import { DatePipe, formatDate, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, Injector, PLATFORM_ID, computed, effect, inject, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { Subscription, timer } from 'rxjs';
import {
  REFERENCE_UI, REPORTES_UI, REPORTE_FORMATO_LABELS, REPORTE_MESES, REPORTE_PARAMETRO_LABELS, TRABAJO_ESTADO_LABELS, TRABAJO_ESTADO_SEVERITY,
} from '@core/constants';
import { TrabajoReporte } from '@core/models';
import { ProductoCacheService, ReporteService, ScopeOptionsService, SessionService, WarehouseCacheService } from '@core/services';
import { ContabilidadService } from '@core/services/contabilidad.service';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { downloadBlob } from '@shared/utils/download-blob';
import { UiError, loadErrorMessage } from './reportes-utils';

const PAGE_SIZE = 10;
export const POLL_MS = 3000;
// About a minute: a restart of the service must not stop the refresh, asking again is what resumes the job.
const MAX_POLL_FAILURES = 20;

@Component({
  selector: 'app-reportes-trabajos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, DatePipe, RequiereDirective, ButtonModule, MessageModule, PaginatorModule, ProgressSpinnerModule, TagModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ common.JOBS }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
        @if (restricted()) { <p class="muted">{{ ui.SCOPE_NOTE }}</p> }
      </div>
      <div class="actions">
        <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [outlined]="true" [loading]="loading()"
          (onClick)="load()" />
        <p-button *appRequiere="'reportes.trabajo.crear'" [label]="ui.NEW" icon="pi pi-plus" routerLink="/reportes/catalogo" />
      </div>
    </div>

    <div aria-live="polite">
      @if (pollStopped()) {
        <p-message severity="warn" [text]="ui.AUTO_STOPPED" styleClass="block" />
      } @else if (inProgress()) {
        <p class="muted">{{ ui.AUTO_REFRESH }}</p>
      }
      @if (notice(); as message) { <p-message [severity]="message.severity" [text]="message.text" styleClass="block" /> }
    </div>

    @if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    }

    @if (loading() && rows().length === 0) {
      <div class="loading-center" role="status" [attr.aria-label]="common.LOADING"><p-progressSpinner /></div>
    } @else {
      <ul class="jobs">
        @for (row of rows(); track row.job.id) {
          <li class="job">
            <div class="job-head">
              <div>
                <h2>{{ row.name }}</h2>
                <span class="muted">{{ row.format }}</span>
              </div>
              <p-tag [value]="row.statusLabel" [severity]="row.severity" />
            </div>
            <dl>
              @for (parameter of row.parameters; track parameter.label) {
                <div><dt>{{ parameter.label }}</dt><dd>{{ parameter.value }}</dd></div>
              }
              <div><dt>{{ ui.REQUESTED }}</dt><dd>{{ row.job.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</dd></div>
              @if (row.job.expiraEn) {
                <div><dt>{{ ui.EXPIRES }}</dt><dd>{{ row.job.expiraEn | date: 'dd/MM/yyyy HH:mm' }}</dd></div>
              }
              @if (row.job.filas !== null) { <div><dt>{{ ui.ROWS }}</dt><dd>{{ row.job.filas }}</dd></div> }
            </dl>

            @if (row.warnings.length > 0) {
              <div class="warnings" role="group" [attr.aria-label]="ui.WARNINGS">
                <strong><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ ui.WARNINGS }}</strong>
                <ul>
                  @for (warning of row.warnings; track $index) { <li>{{ warning }}</li> }
                </ul>
              </div>
            }

            @if (row.job.estado === 'EN_COLA' && row.job.mensaje) { <p class="muted">{{ row.job.mensaje }}</p> }

            @if (row.job.estado === 'FALLIDO') {
              <p-message severity="error" [text]="row.job.mensaje ?? ui.FAILED" />
              <p-button *appRequiere="'reportes.trabajo.crear'" [label]="common.RETRY" icon="pi pi-replay" [ariaLabel]="ui.RETRY_ARIA(row.title)"
                [loading]="busy() === row.job.id" (onClick)="retry(row.job)" />
            } @else if (row.job.disponible) {
              <p-button [label]="ui.DOWNLOAD" icon="pi pi-download" [ariaLabel]="ui.DOWNLOAD_ARIA(row.title)"
                [loading]="busy() === row.job.id" (onClick)="download(row.job)" />
            } @else if (row.job.estado === 'LISTO') {
              <p class="muted">{{ ui.EXPIRED }}</p>
              <p-button *appRequiere="'reportes.trabajo.crear'" [label]="ui.GENERATE_AGAIN" icon="pi pi-replay" severity="secondary" [ariaLabel]="ui.RETRY_ARIA(row.title)"
                [loading]="busy() === row.job.id" (onClick)="retry(row.job)" />
            }
          </li>
        } @empty {
          @if (!loadError()) {
            <li class="empty-msg"><strong>{{ ui.EMPTY }}</strong><br />{{ ui.EMPTY_HINT }}</li>
          }
        }
      </ul>
      @if (total() > pageSize) {
        <p-paginator [rows]="pageSize" [first]="first()" [totalRecords]="total()" (onPageChange)="onPage($event)" />
      }
    }
  `,
  styles: `
    .actions { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
    .muted { color: var(--p-text-muted-color); }
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); margin-bottom: var(--space-md); }
    :host ::ng-deep .block { display: block; margin-bottom: var(--space-md); }
    .jobs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-md); }
    .job { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-sm); padding: 1.25rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
      background: var(--p-content-background); }
    .job.empty-msg, li.empty-msg { display: block; }
    .job-head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-sm); width: 100%; }
    h2 { margin: 0; font-size: 1.05rem; }
    dl { display: flex; flex-wrap: wrap; gap: var(--space-xs) var(--space-lg); margin: 0; }
    dt { font-size: 0.8rem; color: var(--p-text-muted-color); }
    dd { margin: 0; overflow-wrap: anywhere; }
    .warnings { width: 100%; padding: var(--space-sm) var(--space-md); border: 1px solid var(--p-yellow-500);
      border-radius: var(--p-content-border-radius); overflow-wrap: anywhere; }
    .warnings ul { margin: var(--space-xs) 0 0; padding-left: 1.25rem; }
  `,
})
export class ReportesTrabajosPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly reportes = inject(ReporteService);
  private readonly products = inject(ProductoCacheService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly session = inject(SessionService);
  // null while unread or unreadable.
  private readonly branchNames = signal<ReadonlyMap<number, string> | null>(null);
  private readonly branchesLoading = signal(false);
  private readonly submissions = new Map<number, IdempotentSubmission>();

  readonly ui = REPORTES_UI.JOBS;
  readonly common = REPORTES_UI.COMMON;
  readonly pageSize = PAGE_SIZE;

  private readonly jobs = signal<TrabajoReporte[]>([]);
  private readonly names = signal<ReadonlyMap<string, string>>(new Map());
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly pollStopped = signal(false);
  readonly busy = signal<number | null>(null);
  readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  readonly restricted = computed(() => {
    const scope = this.session.scope();
    return scope?.sucursales.modo === 'LISTA' || scope?.bodegas.modo === 'LISTA';
  });
  readonly inProgress = computed(() => this.jobs().some(j => j.estado === 'EN_COLA' || j.estado === 'GENERANDO'));
  readonly rows = computed(() => this.jobs().map(job => ({
    job,
    name: this.names().get(job.reporte) ?? job.reporte,
    title: `${this.names().get(job.reporte) ?? job.reporte}, ${formatDate(job.creadoEn, 'dd/MM/yyyy HH:mm', 'en-US')}`,
    format: REPORTE_FORMATO_LABELS[job.formato],
    statusLabel: TRABAJO_ESTADO_LABELS[job.estado],
    severity: TRABAJO_ESTADO_SEVERITY[job.estado],
    warnings: job.advertencias ?? [],
    parameters: Object.entries(job.parametros).map(([name, value]) => ({
      label: REPORTE_PARAMETRO_LABELS[name] ?? name,
      value: this.parameterValue(name, value),
    })),
  })));

  private readonly injector = inject(Injector);
  private readonly bookNames = signal<ReadonlyMap<number, string> | null>(null);
  private request?: Subscription;
  private poll?: Subscription;
  private pollFailures = 0;

  constructor() {
    this.reportes.catalogo().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: reports => this.names.set(new Map(reports.map(r => [r.codigo, r.nombre]))),
      error: () => undefined,
    });
    effect(() => {
      const ids = this.jobs().map(j => Number(j.parametros['productoId'])).filter(id => id > 0);
      if (ids.length > 0) this.products.ensure(ids);
      if (this.jobs().some(j => j.parametros['bodegaId'])) this.warehouses.loadBodegas();
      if (this.jobs().some(j => j.parametros['sucursalId'])) untracked(() => this.loadBranchNames());
      if (this.jobs().some(j => j.parametros['libroId'])) untracked(() => this.loadBookNames());
    });
    this.load();
  }

  load(): void {
    this.pollStopped.set(false);
    this.pollFailures = 0;
    this.fetch(false);
  }

  onPage(event: PaginatorState): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  download(job: TrabajoReporte): void {
    this.busy.set(job.id);
    this.notice.set(null);
    this.reportes.archivo(job.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(null);
        downloadBlob(blob, job.archivo ?? `${job.reporte}-${job.id}.${job.formato.toLowerCase()}`);
      },
      error: (err: UiError) => {
        this.busy.set(null);
        const text = err.status === 410 ? this.ui.EXPIRED
          : err.status === 409 ? this.ui.NOT_READY
            : loadErrorMessage({ status: err.status, apiError: err.apiError }, this.ui.DOWNLOAD_ERROR);
        this.notice.set({ severity: 'error', text });
        this.load();
      },
    });
  }

  // A new key: repeating the original one would return the same failed job.
  retry(job: TrabajoReporte): void {
    if (this.busy() !== null) return;
    const body = { reporte: job.reporte, formato: job.formato, parametros: job.parametros };
    const submission = this.submissions.get(job.id) ?? new IdempotentSubmission();
    this.submissions.set(job.id, submission);
    this.busy.set(job.id);
    this.notice.set(null);
    this.reportes.solicitar(body, submission.keyFor(body)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submissions.delete(job.id);
        this.busy.set(null);
        this.notice.set({ severity: 'success', text: this.ui.RETRIED });
        this.first.set(0);
        this.load();
      },
      error: (err: UiError) => {
        this.busy.set(null);
        this.notice.set({ severity: 'error', text: loadErrorMessage(err, this.ui.RETRY_ERROR) });
      },
    });
  }

  private fetch(silent: boolean): void {
    this.poll?.unsubscribe();
    this.request?.unsubscribe();
    if (!silent) {
      this.loading.set(true);
      this.loadError.set(null);
    }
    this.request = this.reportes.trabajos(this.first() / PAGE_SIZE, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.pollFailures = 0;
          this.jobs.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
          this.loadError.set(null);
          this.schedule();
        },
        error: (err: UiError) => {
          this.loading.set(false);
          if (silent && ++this.pollFailures < MAX_POLL_FAILURES) {
            this.schedule();
          } else if (silent) {
            this.pollStopped.set(true);
          } else {
            this.jobs.set([]);
            this.total.set(0);
            this.loadError.set(loadErrorMessage(err, this.ui.LOAD_ERROR));
          }
        },
      });
  }

  private schedule(): void {
    if (!this.browser || !this.inProgress()) return;
    this.poll = timer(POLL_MS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.fetch(true));
  }

  private loadBookNames(): void {
    if (this.bookNames()) return;
    this.bookNames.set(new Map());
    this.injector.get(ContabilidadService).libros().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: books => this.bookNames.set(new Map(books.map(b => [b.id, `${b.codigo} · ${b.nombre}`]))),
      error: () => undefined,
    });
  }

  private loadBranchNames(): void {
    if (this.branchNames() || this.branchesLoading()) return;
    this.branchesLoading.set(true);
    this.scopeOptions.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.branchNames.set(new Map(list.map(b => [b.id, b.nombre])));
        this.branchesLoading.set(false);
      },
      error: () => this.branchesLoading.set(false),
    });
  }

  private parameterValue(name: string, value: string): string {
    if (name === 'sucursalId') {
      return this.branchNames()?.get(Number(value))
        ?? (this.branchesLoading() ? REFERENCE_UI.LOADING : this.ui.BRANCH_UNAVAILABLE);
    }
    if (name === 'libroId') return this.bookNames()?.get(Number(value)) ?? this.ui.BOOK_UNAVAILABLE;
    if (name === 'mes') return REPORTE_MESES.find(m => m.value === Number(value))?.label ?? value;
    if (name === 'productoId') {
      const product = this.products.entries().get(Number(value));
      if (product) return `${product.sku} · ${product.nombre}`;
      return product === null ? REFERENCE_UI.PRODUCT_UNAVAILABLE : REFERENCE_UI.LOADING;
    }
    if (name === 'bodegaId') {
      const bodega = this.warehouses.bodegaById().get(Number(value));
      if (bodega) return `${bodega.codigo} · ${bodega.nombre}`;
      return this.warehouses.bodegasLoading() ? REFERENCE_UI.LOADING : REFERENCE_UI.BODEGA_UNAVAILABLE;
    }
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : value;
  }
}
