// Uso: <app-load-error [message]="error()!" (retry)="reload()" />
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { REFERENCE_UI } from '@core/constants';

@Component({
  selector: 'app-load-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule],
  template: `
    <p-message [severity]="severity()" [text]="message()" />
    <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="retry.emit()" />
  `,
  styles: `:host { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 0.75rem; }`,
  host: { role: 'alert' },
})
export class LoadErrorComponent {
  readonly message = input.required<string>();
  readonly severity = input<'error' | 'warn'>('error');
  readonly retry = output<void>();

  protected readonly retryLabel = REFERENCE_UI.RETRY;
}
