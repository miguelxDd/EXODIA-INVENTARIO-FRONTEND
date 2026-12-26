// Uso: <app-scan-scope-bar [message]="ui.SCOPE.SALE" /> dentro de un documento que reclama lecturas (ScanScopeService.bind).
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SCAN_UI } from '@core/constants';
import { ScanHandlerService, ScanScopeService } from '@core/services';
import { BarcodeCameraDialogComponent } from '../barcode-camera-dialog/barcode-camera-dialog.component';

@Component({
  selector: 'app-scan-scope-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, BarcodeCameraDialogComponent],
  template: `
    <div class="scan-bar">
      <p-button type="button" icon="pi pi-qrcode" [label]="ui.SCAN_BUTTON" [ariaLabel]="ui.SCAN_BUTTON_ARIA"
        severity="secondary" [outlined]="true" size="small" [loading]="handler.resolving()"
        (onClick)="camera.set(true)" />
      <span class="scan-bar-status" role="status"><i class="pi pi-bolt" aria-hidden="true"></i>{{ message() }}</span>
    </div>
    <div aria-live="polite">
      @if (scopes.feedback(); as feedback) {
        <p-message [severity]="feedback.severity" [text]="feedback.text" size="small" />
      }
    </div>
    <app-barcode-camera-dialog [(visible)]="camera" (detected)="handler.handle($event)" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 0.75rem; }
    .scan-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .scan-bar-status { display: inline-flex; align-items: center; gap: 0.4rem; color: var(--p-text-muted-color); font-size: 0.875rem; }
  `,
})
export class ScanScopeBarComponent {
  readonly message = input.required<string>();

  readonly ui = SCAN_UI.SCOPE;
  readonly scopes = inject(ScanScopeService);
  readonly handler = inject(ScanHandlerService);
  readonly camera = signal(false);
}
