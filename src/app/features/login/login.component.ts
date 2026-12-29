import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MFA_STEP_UI } from '@core/constants/cuentas.constants';
import { SIGN_IN_UI } from '@core/constants/ui.constants';
import type { FactorMfa } from '@core/models/cuenta.model';
import { SessionService } from '@core/services/session.service';
import { safeReturnUrl } from '@core/utils/erp-link';
import { MfaStepComponent } from '@shared/components/mfa-step/mfa-step.component';
import { retryCountdown } from '@shared/utils/retry-countdown';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, InputTextModule, ButtonModule, MessageModule, MfaStepComponent],
  template: `
    <main class="auth-page">
      <section class="auth-card" aria-labelledby="title">
        <header class="auth-brand"><i class="pi pi-box" aria-hidden="true"></i> EXODIA <span>ERP</span></header>
        @if (auth.mfaPending()) {
        <h1 id="title" class="auth-title">{{ mfaUi.TITLE }}</h1>
        <app-mfa-step idPrefix="login" [loading]="loading()" [error]="wait()?.message ?? auth.notice()"
          [blocked]="!!wait()" (verify)="verify($event)" (cancelled)="auth.cancelMfa()" />
        @if (wait(); as blocked) { <p class="countdown" aria-hidden="true">{{ blocked.countdown }}</p> }
        } @else {
        <h1 id="title">Iniciar sesión</h1>
        <p>Usa la cuenta que te asignó tu empresa.</p>
        <form [formGroup]="form" (ngSubmit)="submit()" [attr.aria-busy]="loading()">
          <label for="username">Usuario</label>
          <input pInputText id="username" formControlName="username" autocomplete="username"
            [readOnly]="loading()" required maxlength="120" />
          <label for="password">Contraseña</label>
          <input pInputText id="password" type="password" formControlName="password"
            [readOnly]="loading()" autocomplete="current-password" required maxlength="256" />
          @if (wait(); as blocked) {
            <p-message severity="error" role="alert">{{ blocked.message }}</p-message>
            <p class="countdown" aria-hidden="true">{{ blocked.countdown }}</p>
          } @else if (submitted() && form.invalid) {
            <p-message severity="warn">Completa el usuario y la contraseña.</p-message>
          } @else if (auth.notice()) {
            <p-message severity="error" role="alert">{{ auth.notice() }}</p-message>
          }
          <p-button type="submit" label="Entrar" [fluid]="true" [loading]="loading()"
            [disabled]="loading() || auth.closing() || !!wait()" />
        </form>
        <a class="auth-link" routerLink="/recuperar">{{ ui.FORGOT }}</a>
        }
      </section>
    </main>
  `,
  styles: [`
    h1 { margin: 2rem 0 .4rem; font: 700 1.7rem var(--font-display); }
    p { color: var(--p-text-muted-color); font-size: .92rem; }
    p { margin: 0 0 .75rem; line-height: 1.5; }
    form { display: grid; grid-template-columns: minmax(0,1fr); gap: .5rem; }
    label { font-size: .9rem; font-weight: 600; margin-top: .85rem; }
    input { width: 100%; min-height: 2.8rem; }
    p-button, p-message { margin-top: 1rem; }
    .countdown { margin: 0; font-variant-numeric: tabular-nums; }
  `],
})
export class LoginComponent {
  protected readonly auth = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly ui = SIGN_IN_UI;
  protected readonly mfaUi = MFA_STEP_UI;
  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    password: ['', [Validators.required, Validators.maxLength(256)]],
  });

  protected readonly wait = retryCountdown(this.auth.retryAt, () => {
    this.auth.retryAt.set(0);
    this.auth.notice.set('');
  });

  protected async submit(): Promise<void> {
    if (this.loading() || this.auth.closing() || this.wait()) return;
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const { username, password } = this.form.getRawValue();
    const success = await this.auth.login(username, password);
    this.form.controls.password.reset();
    this.submitted.set(false);
    this.form.markAsUntouched();
    this.loading.set(false);
    if (success) await this.enter();
  }

  protected async verify(factor: FactorMfa): Promise<void> {
    if (this.loading() || this.wait()) return;
    this.loading.set(true);
    const success = await this.auth.completeMfa(factor);
    this.loading.set(false);
    if (success) await this.enter();
  }

  private async enter(): Promise<void> {
    const back = safeReturnUrl(this.route.snapshot.queryParamMap.get('volver'));
    await this.router.navigateByUrl(back ?? '/inicio', { replaceUrl: true });
  }
}
