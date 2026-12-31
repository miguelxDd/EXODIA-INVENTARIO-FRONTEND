import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { ProgressBarModule } from 'primeng/progressbar';
import { INVITACION_UI, PASSWORD_RULES } from '@core/constants';
import { InvitacionService } from '@core/services/invitacion.service';
import { SessionService } from '@core/services/session.service';
import { readApiError } from '@core/utils/api-error';
import { measurePassword } from '@core/utils/password-strength';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { trimmedPattern } from '@shared/forms/form-validators';
import { retryCountdown } from '@shared/utils/retry-countdown';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type Mode = 'new' | 'existing';
type Failure = { status?: number; headers?: { get(name: string): string | null } };

const USERNAME = /^[a-zA-Z0-9_.@-]{1,120}$/;
const CODE = /^[a-zA-Z0-9_-]{43}$/;
const PASSWORD = /^[^\r\n\0]+$/;
// ACC-011 is a saturated server, not this person's attempts.
const BUSY_CODE = 'ACC-011';
const DEFAULT_RETRY_SECONDS = 60;
const nonNull = { nonNullable: true } as const;

function sameAsPassword(control: AbstractControl): ValidationErrors | null {
  const password = control.parent?.get('password')?.value;
  return control.value && control.value !== password ? { mismatch: true } : null;
}

function codeControl(): FormControl<string> {
  return new FormControl('', { ...nonNull, validators: [Validators.required, trimmedPattern(CODE)] });
}

@Component({
  selector: 'app-invitacion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormFieldComponent, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule,
    PasswordModule, ProgressBarModule, NgTemplateOutlet,
  ],
  templateUrl: './invitacion-page.component.html',
  styleUrl: './invitacion-page.component.scss',
})
export class InvitacionPageComponent {
  protected readonly auth = inject(SessionService);
  private readonly service = inject(InvitacionService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = INVITACION_UI;
  readonly companyId = parseCompany(inject(ActivatedRoute).snapshot.queryParamMap.get('empresa'));
  readonly loginParams = { volver: `/invitacion?empresa=${this.companyId}` };
  readonly signedIn = computed(() => !!this.auth.sessionKey());

  private readonly chosenMode = signal<Mode>('new');
  readonly mode = computed<Mode>(() => (this.signedIn() ? 'existing' : this.chosenMode()));
  readonly sending = signal(false);
  readonly error = signal('');
  readonly registered = signal(false);
  /** Name of the joined company; empty when Accesos did not give it. */
  readonly accepted = signal<string | null>(null);

  readonly registerForm = new FormGroup({
    username: new FormControl('', { ...nonNull, validators: [Validators.required, trimmedPattern(USERNAME)] }),
    code: codeControl(),
    password: new FormControl('', {
      ...nonNull,
      validators: [
        Validators.required, Validators.minLength(PASSWORD_RULES.MIN), Validators.maxLength(PASSWORD_RULES.MAX),
        Validators.pattern(PASSWORD),
      ],
    }),
    confirm: new FormControl('', { ...nonNull, validators: [Validators.required, sameAsPassword] }),
  });
  readonly code = codeControl();
  readonly acceptForm = new FormGroup({ code: this.code });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.registerForm, this.acceptForm]);

  private readonly password = toSignal(this.registerForm.controls.password.valueChanges, { initialValue: '' });
  readonly meter = computed(() => {
    const { level, percent, missing } = measurePassword(this.password(), PASSWORD_RULES.MIN);
    const label = level === 'short' ? this.ui.STRENGTH.short(missing) : this.ui.STRENGTH[level];
    return { level, percent, label };
  });

  private readonly retryAt = signal(0);
  readonly wait = retryCountdown(this.retryAt, () => this.retryAt.set(0));

  constructor() {
    this.registerForm.controls.password.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.registerForm.controls.confirm.updateValueAndValidity());
  }

  choose(mode: Mode): void {
    this.chosenMode.set(mode);
    this.error.set('');
  }

  register(): void {
    if (!this.ready(this.registerForm)) return;
    const { username, code, password } = this.registerForm.getRawValue();
    this.service.register({ empresaId: this.companyId!, usuario: username.trim(), codigo: code.trim(), clave: password })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.registerForm.reset();
          this.sending.set(false);
          this.registered.set(true);
        },
        error: (failure: Failure) => this.fail(failure, this.ui.ERRORS.REGISTER_DENIED, this.ui.ERRORS.USERNAME_TAKEN),
      });
  }

  accept(): void {
    if (!this.ready(this.acceptForm)) return;
    const user = this.auth.username();
    this.service.accept({ empresaId: this.companyId!, codigo: this.code.value.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => void this.showAccepted(),
        error: (failure: Failure) => {
          // The interceptor already ended the session; keep the way back to this invitation.
          if (failure.status === 401) {
            void this.router.navigate(['/login'], { queryParams: this.loginParams, replaceUrl: true });
            return;
          }
          this.fail(failure, this.ui.ERRORS.ACCEPT_DENIED(user), this.ui.ERRORS.ALREADY_MEMBER);
        },
      });
  }

  private ready(form: FormGroup): boolean {
    if (this.companyId === null || this.sending() || this.wait()) return false;
    if (form.invalid) {
      form.markAllAsTouched();
      focusFirstError(this.injector);
      return false;
    }
    this.sending.set(true);
    this.error.set('');
    return true;
  }

  private async showAccepted(): Promise<void> {
    this.acceptForm.reset();
    let name = '';
    try {
      const company = (await this.auth.companies()).find(c => c.id === this.companyId);
      if (company?.codigo && company.nombre) name = `${company.codigo} · ${company.nombre}`;
    } catch {
      // The membership exists even if its name cannot be read.
    }
    this.sending.set(false);
    this.accepted.set(name);
  }

  private fail(failure: Failure, denied: string, conflict: string): void {
    if (this.fieldErrors.show(failure)) focusFirstError(this.fieldInjector);
    this.sending.set(false);
    const errors = this.ui.ERRORS;
    switch (failure.status) {
      case 429: {
        if (readApiError(failure).codigo === BUSY_CODE) {
          this.error.set(readApiError(failure).mensaje);
          return;
        }
        const seconds = Number(failure.headers?.get('Retry-After'));
        this.retryAt.set(Date.now() + (seconds > 0 ? seconds : DEFAULT_RETRY_SECONDS) * 1000);
        return;
      }
      case 400: this.error.set(errors.INVALID); return;
      case 403: this.error.set(denied); return;
      case 409: this.error.set(conflict); return;
      case 0:
      case 503: this.error.set(errors.UNAVAILABLE); return;
      default: this.error.set(errors.UNEXPECTED);
    }
  }
}

function parseCompany(value: string | null): number | null {
  const id = /^[1-9]\d*$/.test(value ?? '') ? Number(value) : NaN;
  return Number.isSafeInteger(id) ? id : null;
}
