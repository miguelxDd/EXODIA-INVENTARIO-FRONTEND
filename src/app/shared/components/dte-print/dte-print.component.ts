import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { PREVIEW_UI } from '@core/constants';
import type { ImpresionConfig, PrintFormat } from '@core/models';
import { ImpresionService } from '@core/services';
import { DocumentPreviewComponent, PreviewSource } from '../document-preview/document-preview.component';

const COPY_OPTIONS = [1, 2, 3, 4, 5];

/** Print button of an issued DTE, with the paper and copies configured for its point of sale. */
@Component({
  selector: 'app-dte-print',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, DialogModule, SelectModule, DocumentPreviewComponent],
  template: `
    <p-button [label]="ui.PRINT" icon="pi pi-print" [loading]="loading()" (onClick)="open()" />
    @if (error()) { <small class="field-error" role="alert">{{ error() }}</small> }
    @if (config()) {
      <p-dialog [header]="ui.DIALOG_TITLE" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true"
        styleClass="dialog-lg" appendTo="body">
        @if (visible()) {
          <app-document-preview [source]="source()" [(format)]="format" [formats]="config()!.formatos"
            [autoPrint]="printOnOpen()">
            <label for="print-copies">{{ ui.COPIES }}</label>
            <p-select inputId="print-copies" [options]="copyOptions" [ngModel]="copies()"
              (ngModelChange)="copies.set($event)" appendTo="body" />
          </app-document-preview>
        }
      </p-dialog>
    }
  `,
  styles: `:host { display: inline-flex; flex-wrap: wrap; align-items: center; gap: .5rem; }`,
})
export class DtePrintComponent {
  readonly code = input.required<string>();
  /** Set right after invoicing: opens and prints by itself if the point of sale asks for it. */
  readonly justIssued = input(false);

  private readonly service = inject(ImpresionService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ui = PREVIEW_UI;
  protected readonly copyOptions = COPY_OPTIONS;
  protected readonly config = signal<ImpresionConfig | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly visible = signal(false);
  protected readonly printOnOpen = signal(false);
  protected readonly format = signal<PrintFormat>('CARTA');
  protected readonly copies = signal(1);
  protected readonly source = computed<PreviewSource>(() => {
    const code = this.code();
    const copies = this.copies();
    return format => this.service.pdf(code, format, copies);
  });

  constructor() {
    effect(() => {
      if (this.justIssued()) untracked(() => this.load(true));
    });
  }

  protected open(): void {
    this.load(false);
  }

  private load(automatic: boolean): void {
    this.loading.set(true);
    this.error.set('');
    this.service.config(this.code()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: config => {
        this.loading.set(false);
        if (automatic && !config.impresionAutomatica) return;
        this.config.set(config);
        this.format.set(config.formato);
        this.copies.set(config.copias);
        this.printOnOpen.set(automatic);
        this.visible.set(true);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(PREVIEW_UI.CONFIG_ERROR);
      },
    });
  }
}
