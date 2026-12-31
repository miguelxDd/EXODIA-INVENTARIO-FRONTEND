import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PASSWORD_RULES } from '@core/constants/administracion.constants';
import { RECOVERY_UI } from '@core/constants/cuentas.constants';
import { CuentaService } from '@core/services/cuenta.service';
import { readApiError } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { retryCountdown } from '@shared/utils/retry-countdown';
import { recoveryFailure } from './recovery-failure';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const TOKEN = /^[\w-]{43}$/;

function sameAsNew(control: AbstractControl): ValidationErrors | null {
  const next = control.parent?.get('next')?.value;
  return control.value && control.value !== next ? { mismatch: true } : null;
}

/** The token arrives in the fragment, so it never reaches a server, and leaves the address bar at once. */
@Component({
  selector: 'app-restablecer-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, FormFieldComponent],
  template: `
    <main class="auth-page">
      <section class="auth-card" aria-labelledby="reset-title">
        <header class="auth-brand"><i class="pi pi-box" aria-hidden="true"></i> EXODIA <span>ERP</span></header>
        <h1 id="reset-title" class="auth-title">{{ ui.RESET_TITLE }}</h1>
        @switch (step()) {
          @case ('done') {
            <p-message severity="success" role="status">{{ ui.RESET_DONE }}</p-message>
          }
          @case ('invalid') {
            <p-message severity="error" role="alert">{{ ui.LINK_INVALID }}</p-message>
            <a class="auth-link" routerLink="/recuperar">{{ ui.REQUEST_NEW_LINK }}</a><br />
          }
          @case ('form') {
            <p class="auth-text">{{ ui.RESET_HELP }}</p>
            <form class="auth-form" [formGroup]="form" (ngSubmit)="submit()" novalidate [attr.aria-busy]="sending()">
              <app-form-field [error]="fieldErrors.of('nueva')" [label]="ui.NEW_PASSWORD" for="reset-password" [control]="form.controls.next">
                <input pInputText id="reset-password" type="password" formControlName="next" autocomplete="new-password" [maxlength]="rules.MAX" />
              </app-form-field>
              <app-form-field [label]="ui.CONFIRM_PASSWORD" for="reset-confirm" [control]="form.controls.confirm" [messages]="{ mismatch: ui.MISMATCH }">
                <input pInputText id="reset-confirm" type="password" formControlName="confirm" autocomplete="new-password" [maxlength]="rules.MAX" />
              </app-form-field>
              @if (needsCode()) {
                <app-form-field [error]="fieldErrors.of('codigoMfa')" [label]="ui.MFA_CODE" for="reset-code" [control]="form.controls.code" [hint]="ui.MFA_HELP">
                  <input pInputText id="reset-code" formControlName="code" autocomplete="one-time-code" maxlength="20" />
                </app-form-field>
              }
              @if (wait(); as blocked) {
                <p-message severity="error" role="alert">{{ blocked.message }}</p-message>
                <p class="auth-text" aria-hidden="true">{{ blocked.countdown }}</p>
              } @else if (error()) {
                <p-message severity="error" role="alert">{{ error() }}</p-message>
              }
              <p-button type="submit" [label]="ui.RESET_SUBMIT" [fluid]="true" [loading]="sending()" [disabled]="sending() || !!wait()" />
            </form>
          }
        }
        <a class="auth-link" routerLink="/login">{{ ui.BACK_TO_LOGIN }}</a>
      </section>
    </main>
  `,
})
export class RestablecerPageComponent {
  private readonly service = inject(CuentaService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = RECOVERY_UI;
  readonly rules = PASSWORD_RULES;

  private token = '';
  /** `reading` is what the server renders: it never sees the fragment. */
  readonly step = signal<'reading' | 'form' | 'invalid' | 'done'>('reading');
  readonly needsCode = signal(false);
  readonly sending = signal(false);
  readonly error = signal('');
  private readonly retryAt = signal(0);
  readonly wait = retryCountdown(this.retryAt, () => this.retryAt.set(0));

  readonly form = new FormGroup({
    next: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(PASSWORD_RULES.MIN), Validators.maxLength(PASSWORD_RULES.MAX)],
    }),
    confirm: new FormControl('', { nonNullable: true, validators: [Validators.required, sameAsNew] }),
    code: new FormControl('', { nonNullable: true }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.form.controls.next.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.confirm.updateValueAndValidity());
    this.route.fragment.pipe(takeUntilDestroyed()).subscribe(fragment => this.read(fragment));
  }

  submit(): void {
    if (this.sending() || this.wait()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { next, code } = this.form.getRawValue();
    this.sending.set(true);
    this.error.set('');
    this.service.confirmRecovery(this.token, next, code.trim() || undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.token = '';
        this.form.reset();
        this.sending.set(false);
        this.step.set('done');
      },
      error: error => this.fail(error, !!code.trim()),
    });
  }

  private read(fragment: string | null): void {
    const value = new URLSearchParams(fragment ?? '').get('t');
    if (value === null) {
      // Without a token there is nothing to do, unless one was already read.
      if (!this.token && this.step() === 'reading' && typeof window !== 'undefined') this.step.set('invalid');
      return;
    }
    this.token = TOKEN.test(value) ? value : '';
    this.form.reset();
    this.error.set('');
    this.needsCode.set(false);
    this.step.set(this.token ? 'form' : 'invalid');
    void this.router.navigate([], { relativeTo: this.route, replaceUrl: true });
  }

  private fail(error: unknown, sentCode: boolean): void {
    if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
    this.sending.set(false);
    const { codigo, estado } = readApiError(error);
    if (codigo === 'ACC-053') {
      this.needsCode.set(true);
      this.form.controls.code.setValidators(Validators.required);
      this.form.controls.code.reset('');
      if (sentCode) this.error.set(this.ui.MFA_WRONG);
      return;
    }
    if (codigo === 'ACC-052') {
      this.token = '';
      this.form.reset();
      this.step.set('invalid');
      return;
    }
    if (estado === 400) {
      this.error.set(this.ui.PASSWORD_REJECTED);
      return;
    }
    const failure = recoveryFailure(error);
    if (failure.retryAt) this.retryAt.set(failure.retryAt);
    else this.error.set(failure.message);
  }
}
