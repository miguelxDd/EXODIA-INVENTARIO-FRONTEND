// Uso: <app-label-preview-dialog [(visible)]="open" [title]="t" [source]="src" /> con una LabelSource (por ejemplo EtiquetaService.contenedor(id, nombre)).
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, linkedSignal, model, signal, untracked } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectButtonModule } from 'primeng/selectbutton';
import { LABEL_PREVIEW_UI } from '@core/constants';
import { LabelSource, LabelSymbology, LabelTemplate } from '@core/models';
import { ProductoCacheService } from '@core/services/producto-cache.service';

type LabelError = { userMessage?: string; codigoError?: string };

@Component({
  selector: 'app-label-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, DialogModule, ButtonModule, MessageModule, ProgressSpinnerModule, SelectButtonModule],
  template: `
    <p-dialog [header]="title()" [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [draggable]="false"
      styleClass="dialog-md">
      @if (templateOptions().length > 1) {
        <p-selectbutton class="choice" [options]="templateOptions()" optionLabel="label" optionValue="value"
          [ngModel]="template()" (ngModelChange)="template.set($event)" [allowEmpty]="false" [ariaLabel]="ui.TEMPLATE_ARIA" />
      }
      @if (symbologyOptions().length > 1) {
        <p-selectbutton class="choice" [options]="symbologyOptions()" optionLabel="label" optionValue="value"
          [ngModel]="symbology()" (ngModelChange)="symbology.set($event)" [allowEmpty]="false" [ariaLabel]="ui.SYMBOLOGY_ARIA" />
      }
      <div class="preview" aria-live="polite">
        @if (loading()) {
          <p-progress-spinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" [attr.aria-label]="ui.LOADING" />
        } @else if (error()) {
          <p-message severity="error" [text]="error()!" />
          @if (productSearch(); as texto) {
            <a routerLink="/catalogo/productos" [queryParams]="{ texto }" (click)="visible.set(false)">{{ ui.PRODUCT_LINK }}</a>
          } @else {
            <p-button type="button" [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
          }
        } @else if (imageUrl()) {
          <img [src]="imageUrl()!" [alt]="ui.IMAGE_ALT" />
        }
      </div>
      @if (actionError()) { <p-message severity="error" [text]="actionError()!" /> }
      <ng-template #footer>
        <div class="actions">
        <p-button type="button" [label]="ui.CLOSE" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.DOWNLOAD_PNG" icon="pi pi-download" [ariaLabel]="ui.DOWNLOAD_PNG_ARIA" severity="secondary" [outlined]="true"
          [disabled]="!imageUrl()" [loading]="busy() === 'png'" (onClick)="download('png')" />
        @if (source()?.zpl) {
          <p-button type="button" [label]="ui.DOWNLOAD_ZPL" icon="pi pi-download" [ariaLabel]="ui.DOWNLOAD_ZPL_ARIA" severity="secondary" [outlined]="true"
            [disabled]="!imageUrl()" [loading]="busy() === 'zpl'" (onClick)="download('zpl')" />
        }
        <p-button type="button" [label]="ui.PRINT" icon="pi pi-print" [disabled]="!imageUrl()" (onClick)="print()" />
        </div>
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .preview { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.5rem; min-height: 10rem; padding: 1rem; background: #fff; border: 1px solid var(--p-content-border-color); border-radius: 6px; }
    .preview a { color: var(--p-primary-color); }
    img { max-width: 100%; max-height: 55vh; width: auto; height: auto; min-width: 0; object-fit: contain; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
    .choice { display: flex; flex-wrap: wrap; justify-content: center; margin-bottom: 0.75rem; }
  `,
})
export class LabelPreviewDialogComponent {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly missingGtin = signal(false);

  readonly visible = model(false);
  readonly title = input.required<string>();
  readonly source = input<LabelSource | null>(null);

  readonly ui = LABEL_PREVIEW_UI;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly imageUrl = signal<string | null>(null);
  readonly busy = signal<'png' | 'zpl' | null>(null);
  readonly template = linkedSignal<LabelSource | null, LabelTemplate | ''>({ source: this.source, computation: () => '' });
  readonly templateOptions = computed(() => ['' as const, ...(this.source()?.templates ?? []).map(t => t.value)]
    .map(value => ({ value, label: this.ui.TEMPLATES[value || 'standard'] })));
  private readonly offered = computed<readonly LabelSymbology[]>(() => {
    const source = this.source();
    const chosen = source?.templates?.find(t => t.value === this.template());
    return chosen?.symbologies ?? source?.symbologies ?? [];
  });
  // A choice survives a change of design, not a change of label.
  readonly symbology = linkedSignal<{ source: LabelSource | null; offered: readonly LabelSymbology[] }, LabelSymbology>({
    source: () => ({ source: this.source(), offered: this.offered() }),
    computation: ({ source, offered }, previous) =>
      previous?.source.source === source && offered.includes(previous.value) ? previous.value : offered[0] ?? 'CODE_128',
  });
  readonly symbologyOptions = computed(() => this.ui.SYMBOLOGIES.filter(option => this.offered().includes(option.value)));
  // The sku to search for once the server says the product has no GTIN.
  readonly productSearch = computed(() => {
    const id = this.source()?.productId;
    if (!this.missingGtin() || !id) return null;
    const products = this.injector.get(ProductoCacheService);
    const state = products.state(id);
    return state.status === 'ready' ? state.value.sku : null;
  });

  constructor() {
    effect(() => {
      const open = this.visible() && this.source();
      this.symbology();
      this.template();
      untracked(() => (open ? this.load() : this.clear()));
    });
    this.destroyRef.onDestroy(() => this.clear());
  }

  load(): void {
    const source = this.source();
    if (!source) return;
    this.clear();
    this.loading.set(true);
    source.preview(this.symbology(), this.template() || null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { this.imageUrl.set(URL.createObjectURL(blob)); this.loading.set(false); },
      error: (err: LabelError) => {
        this.error.set(err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
        if (err.codigoError === 'INV-038' && source.productId) {
          this.injector.get(ProductoCacheService).ensure([source.productId]);
          this.missingGtin.set(true);
        }
      },
    });
  }

  download(format: 'png' | 'zpl'): void {
    const source = this.source();
    const template = this.template() || null;
    const request = format === 'png' ? source?.png(this.symbology(), template) : source?.zpl?.(this.symbology(), template);
    if (!source || !request) return;
    this.busy.set(format);
    this.actionError.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = this.document.createElement('a');
        link.href = url;
        link.download = [source.fileName, this.template()].filter(Boolean).join('-') + `.${format}`;
        link.click();
        URL.revokeObjectURL(url);
        this.busy.set(null);
      },
      error: (err: { userMessage?: string }) => { this.actionError.set(err.userMessage ?? this.ui.DOWNLOAD_ERROR); this.busy.set(null); },
    });
  }

  print(): void {
    const url = this.imageUrl();
    if (!url) return;
    const frame = this.document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
    frame.srcdoc = `<body style="margin:0;text-align:center"><img src="${url}" style="max-width:100%"></body>`;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => frame.remove(), 1000);
    };
    this.document.body.appendChild(frame);
  }

  private clear(): void {
    const url = this.imageUrl();
    if (url) URL.revokeObjectURL(url);
    this.imageUrl.set(null);
    this.error.set(null);
    this.actionError.set(null);
    this.loading.set(false);
    this.missingGtin.set(false);
  }
}
