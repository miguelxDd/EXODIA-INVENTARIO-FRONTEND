import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Observable, Subscription, catchError, distinctUntilChanged, map, of, switchMap, timer } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { REPORTES_UI } from '@core/constants';
import type { FormatoVistaPrevia, PlantillaReporte } from '@core/models';
import { downloadBlob } from '@shared/utils/download-blob';
import { UiError, previewErrorMessage } from '../reportes-utils';

export type PreviewLoader = (request: PlantillaReporte, formato: FormatoVistaPrevia) => Observable<Blob>;

export const PREVIEW_DEBOUNCE_MS = 700;

type Outcome = { blob: Blob } | { error: string };

@Component({
  selector: 'app-plantilla-vista-previa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, ProgressBarModule],
  template: `
    <div class="toolbar">
      <div class="titles">
        <h2 id="tpl-preview-title">{{ ui.PREVIEW }}</h2>
        <small>{{ ui.PREVIEW_SAMPLE }}</small>
      </div>
      <span class="status" role="status">{{ status() }}</span>
      <div class="actions">
        <p-button [label]="ui.PREVIEW_REFRESH" icon="pi pi-refresh" severity="secondary" [text]="true" size="small"
          [disabled]="!request()" (onClick)="refresh()" />
        <p-button [label]="ui.PREVIEW_DOWNLOAD" icon="pi pi-file-excel" severity="secondary" [outlined]="true"
          size="small" [loading]="downloading()" [disabled]="!request()" (onClick)="downloadExcel()" />
        @if (url(); as current) {
          <a class="open" [href]="current" target="_blank" rel="noopener" [attr.aria-label]="ui.PREVIEW_OPEN"
            [title]="ui.PREVIEW_OPEN"><i class="pi pi-external-link" aria-hidden="true"></i></a>
        }
      </div>
    </div>

    <div class="progress">
      @if (loading()) {
        <p-progressbar mode="indeterminate" [style]="{ height: '3px' }" [attr.aria-label]="ui.PREVIEW_UPDATING" />
      }
    </div>

    @if (blocked()) { <p-message severity="warn" [text]="ui.PREVIEW_INVALID" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()" /> }
    @if (error()) {
      <div class="failure" role="alert">
        <p-message severity="error" [text]="error()" />
        <p-button [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="refresh()" />
      </div>
    }

    <div class="viewport" [attr.aria-busy]="loading()">
      @if (!url()) {
        <div class="skeleton" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      } @else if (inlineViewer) {
        <iframe [src]="frameUrl()" [title]="ui.PREVIEW_FRAME" [class.outdated]="loading() || error() || blocked()"></iframe>
      } @else {
        <p class="state">{{ ui.PREVIEW_NO_VIEWER }} <a [href]="url()" target="_blank" rel="noopener">{{ ui.PREVIEW_OPEN }}</a></p>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: .5rem; min-width: 0; height: 100%; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .75rem; }
    .titles { flex: 1 1 14rem; min-width: 0; }
    h2 { margin: 0; font-size: 1rem; font-weight: 700; }
    small, .status { color: var(--p-text-muted-color); font-size: .8rem; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem; }
    .open { display: inline-grid; place-items: center; width: 2.25rem; height: 2.25rem; color: var(--p-text-color);
      border-radius: var(--p-content-border-radius); }
    .open:focus-visible { outline: 2px solid var(--p-primary-color); }
    .progress { height: 3px; }
    .failure { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
    .viewport { flex: 1; min-height: 20rem; border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius); overflow: hidden; background: var(--p-content-hover-background); }
    iframe { display: block; width: 100%; height: 100%; border: 0; transition: opacity var(--transition-fast); }
    iframe.outdated { opacity: .55; }
    .skeleton { display: flex; flex-direction: column; gap: .8rem; width: min(80%, 36rem); margin: 1.5rem auto; padding: 2rem;
      background: #fff; border: 1px solid var(--p-content-border-color); }
    .skeleton i { display: block; height: .8rem; background: #e5e7eb; }
    .skeleton i:first-child { width: 45%; height: 1.4rem; }
    .skeleton i:nth-child(2) { width: 70%; margin-bottom: 1rem; }
    .state { margin: 0; padding: 2rem 1.5rem; text-align: center; color: var(--p-text-muted-color); }
  `,
})
export class PlantillaVistaPreviaComponent {
  /** What to draw; null while there is nothing valid to ask for. */
  readonly request = input.required<PlantillaReporte | null>();
  readonly load = input.required<PreviewLoader>();
  readonly blocked = input(false);
  readonly fileName = input('vista-previa');

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ui = REPORTES_UI.TEMPLATES;
  protected readonly retryLabel = REPORTES_UI.COMMON.RETRY;
  protected readonly inlineViewer = navigator.pdfViewerEnabled !== false;
  readonly loading = signal(false);
  readonly downloading = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly url = signal('');
  private readonly revision = signal(0);

  // Only object URLs built here from the API response reach the iframe.
  protected readonly frameUrl = computed<SafeResourceUrl | null>(() =>
    this.url() ? this.sanitizer.bypassSecurityTrustResourceUrl(`${this.url()}#view=FitH&navpanes=0`) : null);
  protected readonly status = computed(() => {
    if (this.loading()) return this.url() ? this.ui.PREVIEW_UPDATING : this.ui.PREVIEW_WAITING;
    return this.url() && !this.error() && !this.blocked() ? this.ui.PREVIEW_CURRENT : '';
  });

  private readonly trigger = computed(() => ({ request: this.request(), revision: this.revision() }));
  private download?: Subscription;

  constructor() {
    toObservable(this.trigger).pipe(
      distinctUntilChanged((a, b) => a.revision === b.revision && JSON.stringify(a.request) === JSON.stringify(b.request)),
      // switchMap cancels the request in flight as soon as something changes.
      switchMap(({ request }) => request ? this.render(request) : of(null)),
      takeUntilDestroyed(),
    ).subscribe(outcome => this.show(outcome));
    this.destroyRef.onDestroy(() => this.release());
  }

  refresh(): void {
    this.revision.update(n => n + 1);
  }

  downloadExcel(): void {
    const request = this.request();
    if (!request) return;
    this.download?.unsubscribe();
    this.downloading.set(true);
    this.notice.set('');
    this.error.set('');
    this.download = this.load()(request, 'XLSX').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.downloading.set(false);
        downloadBlob(blob, `${this.fileName()}.xlsx`);
        this.notice.set(this.ui.PREVIEW_XLSX_DONE);
      },
      error: (err: UiError) => {
        this.downloading.set(false);
        this.error.set(previewErrorMessage(err, this.ui.PREVIEW_ERROR));
      },
    });
  }

  private render(request: PlantillaReporte): Observable<Outcome> {
    this.loading.set(true);
    this.notice.set('');
    return timer(this.url() ? PREVIEW_DEBOUNCE_MS : 0).pipe(
      switchMap(() => this.load()(request, 'PDF')),
      map((blob): Outcome => ({ blob })),
      catchError((err: UiError) => of({ error: previewErrorMessage(err, this.ui.PREVIEW_ERROR) })),
    );
  }

  private show(outcome: Outcome | null): void {
    this.loading.set(false);
    if (!outcome) return;
    if ('error' in outcome) {
      this.error.set(outcome.error);
      return;
    }
    this.error.set('');
    this.release();
    this.url.set(URL.createObjectURL(new Blob([outcome.blob], { type: 'application/pdf' })));
  }

  private release(): void {
    if (this.url()) URL.revokeObjectURL(this.url());
    this.url.set('');
  }
}
