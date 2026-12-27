import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { FACTURACION_UI } from '@core/constants';
import { DteResponse } from '@core/models';
import { DteService } from '@core/services';
import { DtePrintComponent } from '@shared/components/dte-print/dte-print.component';

const REVOKE_DELAY_MS = 60_000;

@Component({
  selector: 'app-dte-representation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, ProgressSpinnerModule, DtePrintComponent],
  template: `
    <section class="representation" [attr.aria-label]="ui.REPRESENTATION">
      <h2 class="rep-title">{{ ui.REPRESENTATION }}</h2>
      @if (!available()) {
        <p-message severity="info" [text]="ui.NO_PDF_REASON" />
      } @else {
        <div class="rep-body">
          <div class="rep-actions">
            <app-dte-print [code]="document().codigoGeneracion" />
            <p-button [label]="ui.VIEW_PDF" icon="pi pi-file-pdf" severity="secondary" [outlined]="true"
              [loading]="busy() === 'view'" [disabled]="busy() !== null" (onClick)="view()" />
            <p-button [label]="ui.DOWNLOAD_PDF" icon="pi pi-download" severity="secondary" [outlined]="true"
              [loading]="busy() === 'download'" [disabled]="busy() !== null" (onClick)="download()" />
            @if (pdfError()) {
              <small class="field-error" role="alert">{{ pdfError() }}</small>
            }
          </div>
          <div class="rep-qr">
            @if (qrLoading()) {
              <p-progressSpinner strokeWidth="4" styleClass="qr-spinner" [attr.aria-label]="ui.QR_LOADING" />
            } @else if (qrUrl(); as src) {
              <img [src]="src" [alt]="ui.QR_ALT" width="160" height="160" />
              @if (publicLink(); as link) {
                <div class="rep-link">
                  <span class="label">{{ ui.PUBLIC_LINK }}</span>
                  <a [href]="link" target="_blank" rel="noopener noreferrer" class="mono">{{ link }}</a>
                  <small class="muted">{{ ui.PUBLIC_LINK_NOTE }}</small>
                </div>
              }
            } @else {
              <div role="alert" class="qr-error">
                <small class="field-error">{{ ui.QR_ERROR }}</small>
                <p-button [label]="ui.QR_RETRY" icon="pi pi-refresh" size="small" [text]="true" (onClick)="reloadQr()" />
              </div>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .representation { margin-bottom: 1.25rem; }
    .rep-title { font-size: 1.05rem; margin: 0 0 .5rem; }
    .rep-body { display: flex; flex-wrap: wrap; gap: 1.5rem; align-items: flex-start; }
    .rep-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
    .rep-qr { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 1rem; min-width: 0; }
    .rep-qr img { border: 1px solid var(--p-content-border-color); border-radius: 6px; background: #fff; }
    .rep-link { display: flex; flex-direction: column; gap: .25rem; max-width: 26rem; min-width: 0; }
    .label { font-size: .8125rem; color: var(--p-text-muted-color); }
    .mono { font-family: var(--p-font-family-mono, monospace); font-size: .8125rem; word-break: break-all; }
    .muted { color: var(--p-text-muted-color); }
    .qr-error { display: flex; align-items: center; gap: .5rem; }
    :host ::ng-deep .qr-spinner { width: 2.5rem; height: 2.5rem; }
  `,
})
export class DteRepresentationComponent {
  readonly document = input.required<DteResponse>();

  private readonly dte = inject(DteService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ui = FACTURACION_UI.DOCUMENTS;
  protected readonly available = computed(() => !!this.document().selloRecepcion);
  protected readonly busy = signal<'view' | 'download' | null>(null);
  protected readonly pdfError = signal('');
  protected readonly qrLoading = signal(false);
  protected readonly qrUrl = signal<SafeUrl | null>(null);
  protected readonly publicLink = signal<string | null>(null);

  private readonly qrReload = signal(0);
  private qrObjectUrl: string | null = null;

  constructor() {
    const request = computed(() => ({ code: this.document().codigoGeneracion, ok: this.available(), n: this.qrReload() }), {
      equal: (a, b) => a.code === b.code && a.ok === b.ok && a.n === b.n,
    });
    toObservable(request).pipe(
      tap(() => {
        this.releaseQr();
        this.qrLoading.set(this.available());
      }),
      switchMap(r => (r.ok
        ? forkJoin({
          blob: this.dte.qr(r.code).pipe(catchError(() => of(null))),
          link: this.dte.publicLink(r.code).pipe(catchError(() => of(null))),
        })
        : of({ blob: null, link: null }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ blob, link }) => {
      this.qrLoading.set(false);
      this.publicLink.set(link);
      if (blob) {
        this.qrObjectUrl = URL.createObjectURL(new Blob([blob], { type: 'image/svg+xml' }));
        this.qrUrl.set(this.sanitizer.bypassSecurityTrustUrl(this.qrObjectUrl));
      }
    });
    this.destroyRef.onDestroy(() => this.releaseQr());
  }

  protected reloadQr(): void {
    this.qrReload.update(n => n + 1);
  }

  protected view(): void {
    // Opened synchronously so the browser does not treat the async navigation as a blocked popup.
    const target = window.open('', '_blank');
    this.fetchPdf('view', url => {
      if (target) {
        target.location.href = url;
      } else {
        this.pdfError.set(this.ui.PDF_POPUP_BLOCKED);
      }
    }, () => target?.close());
  }

  protected download(): void {
    const name = `${this.document().numeroControl ?? this.document().codigoGeneracion}.pdf`;
    this.fetchPdf('download', url => {
      const link = window.document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
    });
  }

  private fetchPdf(mode: 'view' | 'download', use: (url: string) => void, onFail?: () => void): void {
    this.busy.set(mode);
    this.pdfError.set('');
    this.dte.pdf(this.document().codigoGeneracion).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(null);
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        use(url);
        setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
      },
      error: (err: { status?: number }) => {
        onFail?.();
        this.busy.set(null);
        this.pdfError.set(err.status === 404 ? this.ui.PDF_NOT_FOUND : this.ui.PDF_ERROR);
      },
    });
  }

  private releaseQr(): void {
    if (this.qrObjectUrl) {
      URL.revokeObjectURL(this.qrObjectUrl);
      this.qrObjectUrl = null;
    }
    this.qrUrl.set(null);
    this.publicLink.set(null);
  }
}
