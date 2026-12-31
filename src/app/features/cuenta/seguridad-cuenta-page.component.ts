import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ACCOUNT_UI, MFA_UI } from '@core/constants/cuentas.constants';
import type { CuentaResponse } from '@core/models/cuenta.model';
import { CuentaService } from '@core/services/cuenta.service';
import { SessionService } from '@core/services/session.service';
import { ChangePasswordDialogComponent } from '../../layout/account-dialogs.component';
import { AccountNavComponent } from './account-nav.component';
import { accountError } from './account-error';
import { MfaEnrollComponent } from './mfa-enroll.component';
import { MfaManageComponent } from './mfa-manage.component';

@Component({
  selector: 'app-seguridad-cuenta-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonModule, MessageModule, ProgressSpinnerModule, TagModule, AccountNavComponent, ChangePasswordDialogComponent,
    MfaEnrollComponent, MfaManageComponent,
  ],
  template: `
    <div class="page-header"><div><h1>{{ ui.SECURITY_TITLE }}</h1><p>{{ ui.SECURITY_SUBTITLE }}</p></div></div>
    <app-account-nav />

    <section class="surface-panel" aria-labelledby="password-title">
      <h2 id="password-title">{{ ui.PASSWORD_SECTION }}</h2>
      <p class="field-hint">{{ ui.PASSWORD_HELP }}</p>
      <p-button type="button" [label]="ui.PASSWORD_CHANGE" icon="pi pi-key" severity="secondary" [outlined]="true" (onClick)="passwordVisible.set(true)" />
    </section>
    <app-change-password-dialog [(visible)]="passwordVisible" />

    <section class="surface-panel" aria-labelledby="mfa-title">
      <h2 id="mfa-title">{{ mfaUi.TITLE }}</h2>
      <p class="field-hint">{{ mfaUi.HELP }}</p>
      @if (account(); as me) {
        <p><p-tag [value]="me.mfaActivo ? mfaUi.ON : mfaUi.OFF" [severity]="me.mfaActivo ? 'success' : 'warn'" /></p>
        @if (notice()) { <p-message severity="success" role="status">{{ notice() }}</p-message> }
        @if (me.mfaActivo) {
          <app-mfa-manage [remaining]="me.codigosRecuperacionRestantes" (renewed)="load()" (disabled)="onDisabled()" />
        } @else if (enrolling()) {
          <app-mfa-enroll (done)="onEnrolled()" />
        } @else {
          <p-button type="button" [label]="mfaUi.START" icon="pi pi-shield" (onClick)="start()" />
        }
      } @else if (loadError()) {
        <p-message severity="error" [text]="loadError()" />
        <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      } @else {
        <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner strokeWidth="3" /></div>
      }
    </section>
  `,
})
export class SeguridadCuentaPageComponent {
  private readonly service = inject(CuentaService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ACCOUNT_UI;
  readonly mfaUi = MFA_UI;

  readonly account = signal<CuentaResponse | null>(null);
  readonly loadError = signal('');
  readonly notice = signal('');
  readonly enrolling = signal(false);
  readonly passwordVisible = signal(false);

  constructor() {
    this.load();
  }

  load(): void {
    this.loadError.set('');
    this.service.account().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: account => this.account.set(account),
      error: error => this.loadError.set(accountError(error)),
    });
  }

  start(): void {
    this.notice.set('');
    this.enrolling.set(true);
  }

  onEnrolled(): void {
    this.enrolling.set(false);
    this.load();
    // The grace notice of the shell comes from the session.
    void this.session.refresh();
  }

  onDisabled(): void {
    this.notice.set(this.mfaUi.DISABLED);
    this.load();
    void this.session.refresh();
  }
}
