import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { MFA_UI } from '@core/constants/cuentas.constants';
import { SessionService } from '@core/services/session.service';
import { MfaEnrollComponent } from './mfa-enroll.component';

/** Outside the shell on purpose: a restricted session cannot load anything else. */
@Component({
  selector: 'app-restricted-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, MfaEnrollComponent],
  template: `
    <main class="auth-page">
      <section class="auth-card" aria-labelledby="restricted-title">
        <h1 id="restricted-title" class="auth-title">{{ ui.RESTRICTED_TITLE }}</h1>
        <p class="auth-text">{{ help() }}</p>
        <p class="auth-text">{{ ui.HELP }}</p>
        @if (stuck()) {
          <p-message severity="warn" role="alert">{{ ui.RESTRICTED_STILL }}</p-message>
        } @else {
          <app-mfa-enroll (done)="enter()" />
        }
        <p-button type="button" [label]="ui.RESTRICTED_LOGOUT" icon="pi pi-sign-out" severity="secondary" [text]="true"
          (onClick)="session.logout()" />
      </section>
    </main>
  `,
})
export class RestrictedPageComponent {
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly ui = MFA_UI;
  readonly help = computed(() => MFA_UI.RESTRICTED_HELP(this.session.companyName()));
  readonly stuck = signal(false);

  async enter(): Promise<void> {
    if (await this.session.refresh() && !this.session.restricted()) {
      await this.router.navigateByUrl('/inicio', { replaceUrl: true });
      return;
    }
    this.stuck.set(true);
  }
}
