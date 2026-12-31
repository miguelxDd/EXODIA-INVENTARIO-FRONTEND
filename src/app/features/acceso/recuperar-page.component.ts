import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { RECOVERY_UI } from '@core/constants/cuentas.constants';
import { CuentaService } from '@core/services/cuenta.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { retryCountdown } from '@shared/utils/retry-countdown';
import { recoveryFailure } from './recovery-failure';
import { serverFieldErrors } from '@core/utils/server-field-errors';

@Component({
  selector: 'app-recuperar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, FormFieldComponent],
  template: `
    <main class="auth-page">
      <section class="auth-card" aria-labelledby="recover-title">
        <header class="auth-brand"><i class="pi pi-box" aria-hidden="true"></i> EXODIA <span>ERP</span></header>
        <h1 id="recover-title" class="auth-title">{{ ui.REQUEST_TITLE }}</h1>
        @if (sent()) {
          <p-message severity="success" role="status">{{ ui.REQUEST_SENT }}</p-message>
          <p class="auth-text">{{ ui.REQUEST_SENT_HELP }}</p>
          <p-button type="button" [label]="ui.REQUEST_AGAIN" [link]="true" (onClick)="sent.set(false)" />
        } @else {
          <p class="auth-text">{{ ui.REQUEST_HELP }}</p>
          <form class="auth-form" (submit)="$event.preventDefault(); submit()" novalidate [attr.aria-busy]="sending()">
            <app-form-field [error]="fieldErrors.of('identificador')" [label]="ui.IDENTIFIER" for="recover-identifier" [control]="identifier">
              <input pInputText id="recover-identifier" [formControl]="identifier" autocomplete="username" maxlength="254" />
            </app-form-field>
            @if (wait(); as blocked) {
              <p-message severity="error" role="alert">{{ blocked.message }}</p-message>
              <p class="auth-text" aria-hidden="true">{{ blocked.countdown }}</p>
            } @else if (error()) {
              <p-message severity="error" role="alert">{{ error() }}</p-message>
            }
            <p-button type="submit" [label]="ui.REQUEST_SUBMIT" [fluid]="true" [loading]="sending()" [disabled]="sending() || !!wait()" />
          </form>
        }
        <a class="auth-link" routerLink="/login">{{ ui.BACK_TO_LOGIN }}</a>
      </section>
    </main>
  `,
})
export class RecuperarPageComponent {
  private readonly service = inject(CuentaService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = RECOVERY_UI;

  readonly sending = signal(false);
  readonly sent = signal(false);
  readonly error = signal('');
  private readonly retryAt = signal(0);
  readonly wait = retryCountdown(this.retryAt, () => this.retryAt.set(0));
  readonly identifier = new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.identifier]);

  submit(): void {
    if (this.sending() || this.wait()) return;
    if (this.identifier.invalid) {
      this.identifier.markAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.sending.set(true);
    this.error.set('');
    this.service.requestRecovery(this.identifier.value.trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.identifier.reset('');
        this.sending.set(false);
        this.sent.set(true);
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.sending.set(false);
        const failure = recoveryFailure(error);
        if (failure.retryAt) this.retryAt.set(failure.retryAt);
        else this.error.set(failure.message);
      },
    });
  }
}
