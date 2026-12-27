import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, linkedSignal, model, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Observable, catchError, from, map, of, switchMap, tap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { PREVIEW_UI, PRINT_FORMAT_LABELS } from '@core/constants';
import type { PrintFormat } from '@core/models';

export type PreviewSource = (format: PrintFormat) => Observable<Blob>;

type Result = { url: string } | { error: string } | null;

const AUTOMATIC = 'AUTOMATIC';
type PaperChoice = PrintFormat | typeof AUTOMATIC;

// The PDF viewer needs a moment after the frame loads before it accepts print().
const PRINT_DELAY_MS = 500;

let nextId = 0;

@Component({
  selector: 'app-document-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule],
  template: `
    <div class="toolbar">
      <label [attr.for]="formatId">{{ ui.FORMAT }}</label>
      <p-select [inputId]="formatId" [options]="options()" optionLabel="label" optionValue="value"
        [ngModel]="selected()" (ngModelChange)="select($event)" appendTo="body" />
      <ng-content />
      <span class="spacer"></span>
      @if (url(); as current) {
        <a class="open" [href]="current" target="_blank" rel="noopener">{{ ui.OPEN }}</a>
      }
      <p-button [label]="ui.PRINT" icon="pi pi-print" [disabled]="!url() || loading()" (onClick)="print()" />
    </div>
    <div class="viewport" [attr.aria-busy]="loading()">
      @if (loading()) {
        <div class="overlay" role="status">
          <p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" [ariaLabel]="ui.LOADING" />
        </div>
      }
      @if (error()) {
        <div class="state" role="alert">
          <p-message severity="error" [text]="error()" />
          <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="reload()" />
        </div>
      } @else if (frameUrl(); as src) {
        <iframe #frame [src]="src" [title]="ui.FRAME_TITLE" (load)="onFrameLoad()"></iframe>
      } @else if (!loading()) {
        <p class="state muted">{{ ui.EMPTY }}</p>
      }
    </div>
    <small class="muted">{{ ui.SCALE_HINT }}</small>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: .5rem; min-width: 0; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
    .spacer { flex: 1; }
    .open { font-size: .875rem; }
    .viewport { position: relative; height: min(62vh, 44rem); border: 1px solid var(--p-content-border-color); border-radius: 6px; overflow: hidden; }
    iframe { width: 100%; height: 100%; border: 0; }
    .overlay { position: absolute; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--p-content-background) 70%, transparent); }
    .state { display: flex; flex-direction: column; align-items: center; gap: .5rem; padding: 1.5rem; margin: 0; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class DocumentPreviewComponent {
  readonly source = input.required<PreviewSource>();
  readonly format = model<PrintFormat>('CARTA');
  readonly formats = input<PrintFormat[]>(['TICKET_58MM', 'TICKET_80MM', 'MEDIA_CARTA', 'CARTA']);
  readonly autoPrint = input(false);
  /** When given, the server can choose the paper and that choice is offered first. */
  readonly automaticSource = input<(() => Observable<Blob>) | null>(null);
  readonly printed = output<void>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  protected readonly ui = PREVIEW_UI;
  protected readonly formatId = `preview-format-${++nextId}`;
  private readonly automatic = linkedSignal(() => this.automaticSource() !== null);
  protected readonly options = computed(() => {
    const papers = this.formats().map(value => ({ value: value as PaperChoice, label: PRINT_FORMAT_LABELS[value] }));
    return this.automaticSource() ? [{ value: AUTOMATIC, label: PREVIEW_UI.AUTOMATIC_FORMAT }, ...papers] : papers;
  });
  protected readonly selected = computed<PaperChoice>(() => this.automatic() ? AUTOMATIC : this.format());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly url = signal('');
  // Only object URLs built here from the API response reach the iframe.
  protected readonly frameUrl = computed<SafeResourceUrl | null>(() =>
    this.url() ? this.sanitizer.bypassSecurityTrustResourceUrl(this.url()) : null);

  private readonly attempt = signal(0);
  private autoPrinted = false;

  constructor() {
    const request = computed(() => {
      const automatic = this.automatic() ? this.automaticSource() : null;
      const source = this.source();
      const format = automatic ? null : this.format();
      return { load: automatic ?? (() => source(format!)), attempt: this.attempt() };
    });
    toObservable(request).pipe(
      tap(() => this.loading.set(true)),
      switchMap(({ load }) => load().pipe(
        map((blob): Result => ({ url: URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })) })),
        catchError(err => from(serverMessage(err)).pipe(map((error): Result => ({ error })))),
      )),
      catchError(() => of<Result>({ error: PREVIEW_UI.ERROR })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => this.show(result));
    this.destroyRef.onDestroy(() => this.release());
  }

  print(): void {
    const target = this.frame()?.nativeElement.contentWindow;
    try {
      target!.focus();
      target!.print();
    } catch {
      window.open(this.url(), '_blank', 'noopener');
    }
    this.printed.emit();
  }

  protected select(choice: PaperChoice): void {
    this.automatic.set(choice === AUTOMATIC);
    if (choice !== AUTOMATIC) this.format.set(choice);
  }

  protected reload(): void {
    this.attempt.update(n => n + 1);
  }

  protected onFrameLoad(): void {
    if (!this.autoPrint() || this.autoPrinted || !this.url()) return;
    this.autoPrinted = true;
    const timer = setTimeout(() => this.print(), PRINT_DELAY_MS);
    this.destroyRef.onDestroy(() => clearTimeout(timer));
  }

  private show(result: Result): void {
    this.release();
    this.loading.set(false);
    this.error.set(result && 'error' in result ? result.error : '');
    this.url.set(result && 'url' in result ? result.url : '');
  }

  private release(): void {
    if (this.url()) URL.revokeObjectURL(this.url());
  }
}

/** Blob requests carry the API error as a Blob, so the interceptor cannot read its message. */
async function serverMessage(err: { error?: unknown; userMessage?: string }): Promise<string> {
  if (err.error instanceof Blob) {
    try {
      const body = JSON.parse(await err.error.text()) as { mensaje?: string };
      if (body.mensaje) return body.mensaje;
    } catch {
      return err.userMessage ?? PREVIEW_UI.ERROR;
    }
  }
  return err.userMessage ?? PREVIEW_UI.ERROR;
}
