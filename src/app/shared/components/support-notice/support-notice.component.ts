import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { filter } from 'rxjs';
import { SUPPORT_UI } from '@core/constants/ui.constants';
import { SupportNoticeService } from '@core/services/support-notice.service';

const TOAST_KEY = 'support';
const SCOPE_TOAST_KEY = 'scope';

@Component({
  selector: 'app-support-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, ToastModule],
  providers: [MessageService],
  template: `
    <p-toast key="support" position="bottom-left" [breakpoints]="breakpoints">
      <ng-template #message let-message>
        <div class="support">
          <strong>{{ ui.TITLE }}</strong>
          <span>{{ message.detail }}</span>
          <span>{{ ui.CODE(message.data.slice(0, 8)) }}</span>
          <p-button [label]="copyState() === 'copied' ? ui.COPIED : ui.COPY" icon="pi pi-copy" size="small"
            severity="secondary" [ariaLabel]="ui.COPY_LABEL" (onClick)="copy(message.data)" />
          <span role="status">
            @if (copyState() === 'failed') { {{ ui.COPY_FAILED }} <code>{{ message.data }}</code> }
          </span>
        </div>
      </ng-template>
    </p-toast>
    <p-toast key="scope" position="bottom-left" [breakpoints]="breakpoints" />
  `,
  styles: [`
    .support { display: flex; flex-direction: column; align-items: flex-start; gap: .5rem; min-width: 0; }
    code { display: block; user-select: all; overflow-wrap: anywhere; }
  `],
})
export class SupportNoticeComponent {
  private readonly notices = inject(SupportNoticeService);
  private readonly messages = inject(MessageService);

  protected readonly ui = SUPPORT_UI;
  protected readonly copyState = signal<'idle' | 'copied' | 'failed'>('idle');
  protected readonly breakpoints = { '640px': { width: 'auto', left: '1rem', right: '1rem' } };

  constructor() {
    const router = inject(Router);
    const screen = (url: string) => url.split(/[?#]/)[0];
    router.events.pipe(
      filter(event => event instanceof NavigationStart && screen(event.url) !== screen(router.url)),
      takeUntilDestroyed(),
    ).subscribe(() => this.messages.clear(TOAST_KEY));
    effect(() => {
      const failure = this.notices.failure();
      if (!failure) return;
      this.copyState.set('idle');
      // Only the latest failure stays on screen.
      this.messages.clear(TOAST_KEY);
      this.messages.add({ key: TOAST_KEY, severity: 'error', sticky: true, detail: failure.mensaje, data: failure.correlacion });
    });
    effect(() => {
      const denied = this.notices.outOfScope();
      if (!denied) return;
      this.messages.clear(SCOPE_TOAST_KEY);
      this.messages.add({ key: SCOPE_TOAST_KEY, severity: 'warn', summary: denied.mensaje, life: 6000 });
    });
  }

  protected async copy(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.copyState.set('copied');
    } catch {
      this.copyState.set('failed');
    }
  }
}
