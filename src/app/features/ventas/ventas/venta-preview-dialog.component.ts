import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { PREVIEW_UI, VENTAS_UI } from '@core/constants';
import type { PrintFormat } from '@core/models';
import { VentaService } from '@core/services';
import { DocumentPreviewComponent, PreviewSource } from '@shared/components/document-preview/document-preview.component';

@Component({
  selector: 'app-venta-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, DocumentPreviewComponent],
  template: `
    <p-dialog [header]="ui.PREVIEW_TITLE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true"
      styleClass="dialog-lg" appendTo="body">
      <p class="hint">{{ ui.PREVIEW_HINT }} @if (draft()) { {{ ui.PREVIEW_DRAFT_HINT }} }</p>
      <app-document-preview [source]="source()" [automaticSource]="automaticSource()" [(format)]="format" />
      <ng-template #footer>
        <p-button [label]="close" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        @if (canInvoice()) {
          <p-button [label]="ui.INVOICE" icon="pi pi-receipt" (onClick)="invoice.emit()" />
        }
      </ng-template>
    </p-dialog>
  `,
  styles: `.hint { margin: 0 0 .75rem; color: var(--p-text-muted-color); }`,
})
export class VentaPreviewDialogComponent {
  readonly saleId = input.required<number>();
  readonly draft = input(false);
  readonly canInvoice = input(false);
  readonly invoice = output<void>();
  readonly closed = output<void>();

  private readonly ventas = inject(VentaService);

  protected readonly ui = VENTAS_UI.DETAIL;
  protected readonly close = PREVIEW_UI.CLOSE;
  protected readonly format = signal<PrintFormat>('CARTA');
  protected readonly source = computed<PreviewSource>(() => {
    const id = this.saleId();
    return format => this.ventas.vistaPrevia(id, format);
  });
  protected readonly automaticSource = computed(() => {
    const id = this.saleId();
    return () => this.ventas.vistaPrevia(id);
  });
}
