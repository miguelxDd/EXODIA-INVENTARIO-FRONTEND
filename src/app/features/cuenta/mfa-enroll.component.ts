import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MFA_UI, ACCOUNT_UI } from '@core/constants/cuentas.constants';
import type { EnrolamientoMfaResponse } from '@core/models/cuenta.model';
import { CuentaService } from '@core/services/cuenta.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { accountError } from './account-error';
import { RecoveryCodesComponent } from './recovery-codes.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const ENROLLMENT_MS = 10 * 60_000;
const TOTP = /^\s*\d{3}\s?\d{3}\s*$/;

/** Password, QR, first code and recovery codes. `done` fires once the codes are saved. */
@Component({
  selector: 'app-mfa-enroll',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, FormFieldComponent, RecoveryCodesComponent],
  template: `
    @if (codes(); as list) {
      <app-recovery-codes [codes]="list" (done)="done.emit()" />
    } @else if (enrollment(); as data) {
      <p>{{ ui.SCAN_STEP }}</p>
      <img class="qr" [src]="qrUrl()" [alt]="ui.QR_ALT" width="200" height="200" />
      <p class="field-hint">{{ ui.SECRET }}</p>
      <div class="account-actions">
        <code class="secret">{{ secretGroups() }}</code>
        <p-button type="button" icon="pi pi-copy" [text]="true" severity="secondary" [ariaLabel]="ui.COPY_SECRET" (onClick)="copySecret()" />
      </div>
      <p class="field-hint" role="status">{{ feedback() }}</p>
      <a class="auth-link" [href]="data.uri">{{ ui.OPEN_APP }}</a>
      <form class="auth-form" (submit)="$event.preventDefault(); confirm()" novalidate>
        <app-form-field [error]="fieldErrors.of('codigo')" [label]="ui.CODE" for="mfa-confirm-code" [control]="code" [messages]="{ pattern: ui.CODE_INVALID }">
          <input pInputText id="mfa-confirm-code" [formControl]="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" />
        </app-form-field>
        @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }
        <div class="account-actions">
          <p-button type="submit" [label]="ui.CONFIRM" [loading]="busy()" />
          <p-button type="button" [label]="cancel" severity="secondary" [text]="true" (onClick)="reset()" />
        </div>
      </form>
    } @else {
      <form class="auth-form" (submit)="$event.preventDefault(); start()" novalidate>
        <p class="field-hint">{{ ui.PASSWORD_STEP }}</p>
        <app-form-field [error]="fieldErrors.of('clave')" [label]="passwordLabel" for="mfa-password" [control]="password">
          <input pInputText id="mfa-password" type="password" [formControl]="password" autocomplete="current-password" maxlength="256" />
        </app-form-field>
        @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }
        <div><p-button type="submit" [label]="ui.CONTINUE" [loading]="busy()" /></div>
      </form>
    }
  `,
  styles: [`
    /* A QR code is only readable dark on white, whatever the theme. */
    .qr { display: block; max-width: 100%; height: auto; padding: .5rem; background: white; border-radius: var(--radius-sm); }
    .secret { user-select: all; overflow-wrap: anywhere; }
  `],
})
export class MfaEnrollComponent {
  private readonly service = inject(CuentaService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = MFA_UI;
  readonly passwordLabel = ACCOUNT_UI.CURRENT_PASSWORD;
  readonly cancel = ACCOUNT_UI.CANCEL;
  readonly done = output<void>();

  readonly busy = signal(false);
  readonly error = signal('');
  readonly feedback = signal('');
  readonly enrollment = signal<EnrolamientoMfaResponse | null>(null);
  readonly codes = signal<string[] | null>(null);
  private startedAt = 0;

  readonly qrUrl = computed(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(this.enrollment()?.qr ?? '')}`);
  readonly secretGroups = computed(() => this.enrollment()?.secreto.replace(/(.{4})(?=.)/g, '$1 ') ?? '');

  readonly password = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly code = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(TOTP)] });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.password, this.code]);

  start(): void {
    if (this.busy() || !this.check(this.password)) return;
    this.busy.set(true);
    this.error.set('');
    this.service.enrollMfa(this.password.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.password.reset('');
        this.startedAt = Date.now();
        this.enrollment.set(data);
        this.busy.set(false);
      },
      error: error => this.fail(error, {
        'ACC-010': this.ui.WRONG_PASSWORD_OR_CODE, 'ACC-056': this.ui.ALREADY, 'ACC-006': this.ui.UNAVAILABLE,
      }),
    });
  }

  confirm(): void {
    if (this.busy() || !this.check(this.code)) return;
    this.busy.set(true);
    this.error.set('');
    this.service.confirmMfa(this.code.value.replace(/\s/g, '')).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: codes => {
        this.code.reset('');
        this.enrollment.set(null);
        this.codes.set(codes);
        this.busy.set(false);
      },
      error: error => {
        if (Date.now() - this.startedAt >= ENROLLMENT_MS) {
          this.reset();
          this.error.set(this.ui.EXPIRED);
          return;
        }
        this.code.reset('');
        this.fail(error, { 'ACC-053': this.ui.WRONG_CODE, 'ACC-056': this.ui.ALREADY, 'ACC-006': this.ui.UNAVAILABLE });
      },
    });
  }

  reset(): void {
    this.enrollment.set(null);
    this.code.reset('');
    this.error.set('');
    this.feedback.set('');
    this.busy.set(false);
  }

  async copySecret(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.enrollment()?.secreto ?? '');
      this.feedback.set(this.ui.SECRET_COPIED);
    } catch {
      this.feedback.set(this.ui.COPY_FAILED);
    }
  }

  private check(control: FormControl<string>): boolean {
    if (control.valid) return true;
    control.markAsTouched();
    focusFirstError(this.injector);
    return false;
  }

  private fail(error: unknown, byCode: Record<string, string>): void {
    if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
    this.busy.set(false);
    this.error.set(accountError(error, byCode));
  }
}
