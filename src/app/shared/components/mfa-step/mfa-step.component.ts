import { ChangeDetectionStrategy, Component, Injector, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MFA_STEP_UI } from '@core/constants/cuentas.constants';
import type { FactorMfa } from '@core/models/cuenta.model';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

const TOTP = /^\s*\d{3}\s?\d{3}\s*$/;

/** Second step of a sign-in: the code of the app or a recovery code. */
@Component({
  selector: 'app-mfa-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, FormFieldComponent],
  template: `
    <form class="auth-form" (submit)="$event.preventDefault(); submit()" novalidate [attr.aria-busy]="loading()">
      <p class="auth-text">{{ recovery() ? ui.RECOVERY_HELP : ui.TOTP_HELP }}</p>
      <app-form-field [label]="recovery() ? ui.RECOVERY_CODE : ui.CODE" [for]="inputId()" [control]="code"
        [messages]="{ pattern: ui.CODE_INVALID }">
        <input pInputText [id]="inputId()" [formControl]="code" autocomplete="one-time-code" maxlength="20"
          [attr.inputmode]="recovery() ? 'text' : 'numeric'" spellcheck="false" />
      </app-form-field>
      @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }
      <p-button type="submit" [label]="ui.SUBMIT" [fluid]="true" [loading]="loading()" [disabled]="loading() || blocked()" />
      <p-button type="button" [label]="recovery() ? ui.USE_TOTP : ui.USE_RECOVERY" [link]="true" (onClick)="toggle()" />
      <p-button type="button" [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true"
        (onClick)="cancelled.emit()" />
    </form>
  `,
})
export class MfaStepComponent {
  private readonly injector = inject(Injector);
  readonly ui = MFA_STEP_UI;
  readonly idPrefix = input.required<string>();
  readonly loading = input(false);
  readonly blocked = input(false);
  readonly error = input('');
  readonly verify = output<FactorMfa>();
  readonly cancelled = output<void>();

  readonly recovery = signal(false);
  readonly inputId = computed(() => `${this.idPrefix()}-mfa-code`);
  readonly code = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(TOTP)] });

  toggle(): void {
    this.recovery.update(value => !value);
    this.code.setValidators(this.recovery() ? [Validators.required] : [Validators.required, Validators.pattern(TOTP)]);
    this.code.reset('');
  }

  submit(): void {
    if (this.loading() || this.blocked()) return;
    if (this.code.invalid) {
      this.code.markAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.code.value.trim();
    this.verify.emit(this.recovery() ? { codigoRecuperacion: value } : { codigo: value.replace(/\s/g, '') });
    this.code.reset('');
  }
}
