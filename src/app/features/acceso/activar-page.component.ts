import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PASSWORD_RULES } from '@core/constants/administracion.constants';
import { ACTIVATION_UI, RECOVERY_UI } from '@core/constants/cuentas.constants';
import { CuentaService } from '@core/services/cuenta.service';
import type { ActivacionPendiente } from '@core/models';
import { readApiError } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { retryCountdown } from '@shared/utils/retry-countdown';
import { recoveryFailure } from './recovery-failure';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const TOKEN = /^[\w-]{43}$/;

function sameAsNew(control: AbstractControl): ValidationErrors | null {
  const next = control.parent?.get('password')?.value;
  return control.value && control.value !== next ? { mismatch: true } : null;
}

/** As in password recovery, the token travels in the fragment and leaves the address bar at once. */
@Component({
  selector: 'app-activar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, FormFieldComponent],
  template: `
    <main class="auth-page">
      <section class="auth-card" aria-labelledby="activate-title">
        <header class="auth-brand"><i class="pi pi-box" aria-hidden="true"></i> EXODIA <span>ERP</span></header>
        <h1 id="activate-title" class="auth-title">{{ ui.TITLE }}</h1>
        @switch (step()) {
          @case ('reading') {
            <p class="auth-text" role="status">{{ ui.CHECKING }}</p>
          }
          @case ('unavailable') {
            <p-message severity="error" role="alert">{{ error() }}</p-message>
            <p-button [label]="ui.RETRY" icon="pi pi-refresh" [fluid]="true" (onClick)="lookup()" />
          }
          @case ('invalid') {
            <p-message severity="error" role="alert">{{ ui.LINK_INVALID }}</p-message>
          }
          @case ('done') {
            <p-message severity="success" role="status">{{ doneText() }}</p-message>
          }
          @case ('form') {
            <p class="auth-text">{{ help() }}</p>
            <p class="auth-text">{{ ui.USER }}: <strong>{{ pending()?.usuario }}</strong></p>
            <form class="auth-form" [formGroup]="form" (ngSubmit)="submit()" novalidate [attr.aria-busy]="sending()">
              <app-form-field [error]="fieldErrors.of('clave')" [label]="isNew() ? texts.NEW_PASSWORD : ui.CURRENT_PASSWORD" for="activate-password" [control]="form.controls.password">
                <input pInputText id="activate-password" type="password" formControlName="password" [maxlength]="rules.MAX"
                  [autocomplete]="isNew() ? 'new-password' : 'current-password'" />
              </app-form-field>
              @if (isNew()) {
                <app-form-field [label]="texts.CONFIRM_PASSWORD" for="activate-confirm" [control]="form.controls.confirm" [messages]="{ mismatch: texts.MISMATCH }">
                  <input pInputText id="activate-confirm" type="password" formControlName="confirm" autocomplete="new-password" [maxlength]="rules.MAX" />
                </app-form-field>
              }
              @if (wait(); as blocked) {
                <p-message severity="error" role="alert">{{ blocked.message }}</p-message>
                <p class="auth-text" aria-hidden="true">{{ blocked.countdown }}</p>
              } @else if (error()) {
                <p-message severity="error" role="alert">{{ error() }}</p-message>
              }
              <p-button type="submit" [label]="isNew() ? ui.SUBMIT_NEW : ui.SUBMIT_EXISTING" [fluid]="true" [loading]="sending()"
                [disabled]="sending() || !!wait()" />
            </form>
          }
        }
        <a class="auth-link" routerLink="/login">{{ ui.GO_TO_LOGIN }}</a>
      </section>
    </main>
  `,
})
export class ActivarPageComponent {
  private readonly service = inject(CuentaService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ACTIVATION_UI;
  readonly texts = RECOVERY_UI;
  readonly rules = PASSWORD_RULES;

  private token = '';
  readonly step = signal<'reading' | 'unavailable' | 'form' | 'invalid' | 'done'>('reading');
  readonly pending = signal<ActivacionPendiente | null>(null);
  readonly sending = signal(false);
  readonly error = signal('');
  private readonly retryAt = signal(0);
  readonly wait = retryCountdown(this.retryAt, () => this.retryAt.set(0));
  readonly isNew = computed(() => this.pending()?.cuentaNueva ?? true);
  readonly help = computed(() => {
    const company = this.pending()?.empresa ?? '';
    return this.isNew() ? ACTIVATION_UI.NEW_HELP(company) : ACTIVATION_UI.EXISTING_HELP(company);
  });
  readonly doneText = computed(() => ACTIVATION_UI.DONE(this.pending()?.usuario ?? ''));

  readonly form = new FormGroup({
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(PASSWORD_RULES.MAX)] }),
    confirm: new FormControl('', { nonNullable: true, validators: [Validators.required, sameAsNew] }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.form.controls.password.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.confirm.updateValueAndValidity());
    this.route.fragment.pipe(takeUntilDestroyed()).subscribe(fragment => this.read(fragment));
  }

  lookup(): void {
    this.step.set('reading');
    this.error.set('');
    this.service.lookupActivation(this.token).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: pending => {
        this.pending.set(pending);
        const { password, confirm } = this.form.controls;
        if (pending.cuentaNueva) {
          password.addValidators(Validators.minLength(PASSWORD_RULES.MIN));
          confirm.enable();
        } else {
          password.removeValidators(Validators.minLength(PASSWORD_RULES.MIN));
          confirm.disable();
        }
        password.updateValueAndValidity();
        this.step.set('form');
      },
      error: error => {
        if (readApiError(error).codigo === 'ACC-052' || readApiError(error).estado === 400) {
          this.step.set('invalid');
          return;
        }
        const failure = recoveryFailure(error);
        this.error.set(failure.message || RECOVERY_UI.BUSY);
        this.step.set('unavailable');
      },
    });
  }

  submit(): void {
    if (this.sending() || this.wait()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.sending.set(true);
    this.error.set('');
    this.service.activate(this.token, this.form.controls.password.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.token = '';
        this.form.reset();
        this.sending.set(false);
        this.step.set('done');
      },
      error: error => this.fail(error),
    });
  }

  private read(fragment: string | null): void {
    const value = new URLSearchParams(fragment ?? '').get('t');
    if (value === null) {
      if (!this.token && this.step() === 'reading' && typeof window !== 'undefined') this.step.set('invalid');
      return;
    }
    this.token = TOKEN.test(value) ? value : '';
    this.form.reset();
    void this.router.navigate([], { relativeTo: this.route, replaceUrl: true });
    if (this.token) this.lookup();
    else this.step.set('invalid');
  }

  private fail(error: unknown): void {
    if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
    this.sending.set(false);
    const { codigo, estado } = readApiError(error);
    if (codigo === 'ACC-052' || codigo === 'ACC-059') {
      this.token = '';
      this.form.reset();
      this.step.set('invalid');
      return;
    }
    if (codigo === 'ACC-060') {
      this.form.controls.password.reset('');
      this.error.set(ACTIVATION_UI.WRONG_PASSWORD);
      return;
    }
    if (estado === 400) {
      this.error.set(RECOVERY_UI.PASSWORD_REJECTED);
      return;
    }
    const failure = recoveryFailure(error);
    if (failure.retryAt) this.retryAt.set(failure.retryAt);
    else this.error.set(failure.message);
  }
}
