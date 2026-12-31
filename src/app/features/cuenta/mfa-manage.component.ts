import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ACCOUNT_UI, MFA_UI } from '@core/constants/cuentas.constants';
import { CuentaService } from '@core/services/cuenta.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { accountError } from './account-error';
import { RecoveryCodesComponent } from './recovery-codes.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type Action = 'none' | 'renew' | 'disable';

/** New recovery codes and turning two-step verification off. */
@Component({
  selector: 'app-mfa-manage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, FormFieldComponent, RecoveryCodesComponent],
  template: `
    @if (codes(); as list) {
      <app-recovery-codes [codes]="list" (done)="finish()" />
    } @else {
      <p>{{ ui.REMAINING(remaining()) }}</p>
      @switch (action()) {
        @case ('renew') {
          <form class="auth-form" (submit)="$event.preventDefault(); renew()" novalidate>
            <p class="field-hint">{{ ui.RENEW_HELP }}</p>
            <app-form-field [error]="fieldErrors.of('codigo')" [label]="ui.CODE" for="mfa-renew-code" [control]="totp" [messages]="{ pattern: ui.CODE_INVALID }">
              <input pInputText id="mfa-renew-code" [formControl]="totp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" />
            </app-form-field>
            @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }
            <div class="account-actions">
              <p-button type="submit" [label]="ui.RENEW_SUBMIT" [loading]="busy()" />
              <p-button type="button" [label]="cancel" severity="secondary" [text]="true" (onClick)="choose('none')" />
            </div>
          </form>
        }
        @case ('disable') {
          <form class="auth-form" (submit)="$event.preventDefault(); disable()" novalidate>
            <p class="field-hint">{{ ui.DISABLE_HELP }}</p>
            <app-form-field [error]="fieldErrors.of('clave')" [label]="passwordLabel" for="mfa-disable-password" [control]="password">
              <input pInputText id="mfa-disable-password" type="password" [formControl]="password" autocomplete="current-password" maxlength="256" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('codigo')" [label]="ui.DISABLE_CODE" for="mfa-disable-code" [control]="factor">
              <input pInputText id="mfa-disable-code" [formControl]="factor" autocomplete="one-time-code" maxlength="20" />
            </app-form-field>
            @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }
            <div class="account-actions">
              <p-button type="submit" severity="danger" [label]="ui.DISABLE_SUBMIT" [loading]="busy()" />
              <p-button type="button" [label]="cancel" severity="secondary" [text]="true" (onClick)="choose('none')" />
            </div>
          </form>
        }
        @default {
          <div class="account-actions">
            <p-button type="button" [label]="ui.RENEW" icon="pi pi-refresh" severity="secondary" [outlined]="true" (onClick)="choose('renew')" />
            <p-button type="button" [label]="ui.DISABLE" icon="pi pi-times" severity="danger" [outlined]="true" (onClick)="choose('disable')" />
          </div>
        }
      }
    }
  `,
})
export class MfaManageComponent {
  private readonly service = inject(CuentaService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = MFA_UI;
  readonly passwordLabel = ACCOUNT_UI.CURRENT_PASSWORD;
  readonly cancel = ACCOUNT_UI.CANCEL;
  readonly remaining = input.required<number>();
  readonly renewed = output<void>();
  readonly disabled = output<void>();

  readonly action = signal<Action>('none');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly codes = signal<string[] | null>(null);

  readonly totp = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{6}$/)] });
  readonly password = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly factor = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.totp, this.password, this.factor]);

  choose(action: Action): void {
    this.action.set(action);
    this.error.set('');
    this.totp.reset('');
    this.password.reset('');
    this.factor.reset('');
  }

  renew(): void {
    if (this.busy() || !this.check(this.totp)) return;
    this.busy.set(true);
    this.service.renewRecoveryCodes(this.totp.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: codes => {
        this.busy.set(false);
        this.choose('none');
        this.codes.set(codes);
      },
      error: error => this.fail(error, { 'ACC-053': this.ui.WRONG_CODE, 'ACC-006': this.ui.UNAVAILABLE }),
    });
  }

  disable(): void {
    if (this.busy() || !this.check(this.password, this.factor)) return;
    this.busy.set(true);
    this.service.disableMfa(this.password.value, this.factor.value.trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.choose('none');
        this.disabled.emit();
      },
      error: error => this.fail(error, {
        'ACC-010': this.ui.WRONG_PASSWORD_OR_CODE, 'ACC-053': this.ui.WRONG_PASSWORD_OR_CODE,
        'ACC-055': this.ui.DISABLE_REQUIRED, 'ACC-006': this.ui.UNAVAILABLE,
      }),
    });
  }

  finish(): void {
    this.codes.set(null);
    this.renewed.emit();
  }

  private check(...controls: FormControl<string>[]): boolean {
    if (controls.every(control => control.valid)) return true;
    controls.forEach(control => control.markAsTouched());
    focusFirstError(this.injector);
    return false;
  }

  private fail(error: unknown, byCode: Record<string, string>): void {
    if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
    this.busy.set(false);
    this.error.set(accountError(error, byCode));
  }
}
