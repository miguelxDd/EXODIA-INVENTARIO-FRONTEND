import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Observable, Subscription } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectButtonModule } from 'primeng/selectbutton';
import { REPORTES_UI, VISTA_PREVIA_FORMATO_OPTIONS } from '@core/constants';
import type { FormatoVistaPrevia } from '@core/models';
import { downloadBlob } from '@shared/utils/download-blob';
import { UiError, blobErrorMessage } from '../reportes-utils';

/** Returns null when the form is not ready to be previewed. */
export type PreviewLoader = (formato: FormatoVistaPrevia) => Observable<Blob> | null;

@Component({
  selector: 'app-plantilla-vista-previa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, MessageModule, ProgressSpinnerModule, SelectButtonModule],
  template: `
    <div class="toolbar">
      <div class="format" role="group" aria-labelledby="tpl-preview-format">
        <span class="field-label" id="tpl-preview-format">{{ ui.PREVIEW_FORMAT }}</span>
        <p-selectbutton [options]="formats" optionLabel="label" optionValue="value" [allowEmpty]="false"
          [ngModel]="format()" (ngModelChange)="format.set($event)" ariaLabelledBy="tpl-preview-format" />
      </div>
      <p-button [label]="actionLabel()" [icon]="actionIcon()" [loading]="loading()" (onClick)="refresh()" />
    </div>

    @if (stale() && (url() || notice())) { <p-message severity="warn" [text]="ui.PREVIEW_STALE" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()" /> }
    @if (error()) {
      <div role="alert"><p-message severity="error" [text]="error()" /></div>
    }

    <div class="viewport" [attr.aria-busy]="loading()">
      @if (loading()) {
        <div class="overlay" role="status">
          <p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" [ariaLabel]="actionLabel()" />
        </div>
      }
      @if (frameUrl(); as src) {
        <iframe [src]="src" [title]="ui.PREVIEW_FRAME"></iframe>
      } @else {
        <p class="state">{{ ui.PREVIEW_EMPTY }}</p>
      }
    </div>
    @if (url(); as current) {
      <a class="open" [href]="current" target="_blank" rel="noopener">
        <i class="pi pi-external-link" aria-hidden="true"></i> {{ ui.PREVIEW_OPEN }}
      </a>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: .75rem; }
    .format { display: flex; flex-direction: column; gap: var(--form-label-gap); }
    .field-label { font-size: .875rem; font-weight: 600; }
    .viewport { position: relative; height: min(72vh, 52rem); min-height: 20rem; border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius); overflow: hidden; background: var(--p-content-background); }
    iframe { width: 100%; height: 100%; border: 0; }
    .overlay { position: absolute; inset: 0; display: grid; place-items: center;
      background: color-mix(in srgb, var(--p-content-background) 70%, transparent); }
    .state { margin: 0; padding: 2rem 1.5rem; text-align: center; color: var(--p-text-muted-color); }
    .open { align-self: flex-start; font-size: .875rem; }
  `,
})
export class PlantillaVistaPreviaComponent {
  readonly source = input.required<PreviewLoader>();
  readonly stale = input(false);
  readonly fileName = input('vista-previa');
  readonly generated = output<void>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ui = REPORTES_UI.TEMPLATES;
  protected readonly formats = [...VISTA_PREVIA_FORMATO_OPTIONS];
  readonly format = signal<FormatoVistaPrevia>('PDF');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly url = signal('');
  protected readonly actionLabel = computed(() => this.format() === 'PDF' ? this.ui.PREVIEW_REFRESH : this.ui.PREVIEW_DOWNLOAD);
  protected readonly actionIcon = computed(() => this.format() === 'PDF' ? 'pi pi-refresh' : 'pi pi-download');
  // Only object URLs built here from the API response reach the iframe.
  protected readonly frameUrl = computed<SafeResourceUrl | null>(() =>
    this.url() ? this.sanitizer.bypassSecurityTrustResourceUrl(this.url()) : null);

  private request?: Subscription;

  constructor() {
    this.destroyRef.onDestroy(() => this.release());
  }

  refresh(): void {
    const format = this.format();
    const load = this.source()(format);
    this.notice.set('');
    if (!load) {
      this.error.set(this.ui.PREVIEW_INVALID);
      return;
    }
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.request = load.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.loading.set(false);
        if (format === 'PDF') {
          this.release();
          this.url.set(URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })));
        } else {
          downloadBlob(blob, `${this.fileName()}.xlsx`);
          this.notice.set(this.ui.PREVIEW_XLSX_DONE);
        }
        this.generated.emit();
      },
      error: (err: UiError & { error?: unknown }) => {
        this.loading.set(false);
        void blobErrorMessage(err, this.ui.PREVIEW_ERROR).then(message => this.error.set(message));
      },
    });
  }

  private release(): void {
    if (this.url()) URL.revokeObjectURL(this.url());
    this.url.set('');
  }
}
