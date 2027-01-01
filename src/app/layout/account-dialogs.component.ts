import { ChangeDetectionStrategy, Component, inject, model, signal, Injector } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SHELL_UI } from '@core/constants';
import { SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

@Component({
  selector: 'app-change-password-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule],
  template: `
    <p-dialog [header]="ui.ACCOUNT_PASSWORD" [visible]="visible()" (visibleChange)="close()" [modal]="true"
      [draggable]="false" styleClass="dialog-sm">
      <form [formGroup]="form" (ngSubmit)="submit()" class="form">
        <p class="field-hint">{{ ui.PASSWORD_HINT }}</p>
        <app-form-field [error]="fieldErrors.of('current')" [label]="ui.PASSWORD_CURRENT" for="password-current" [control]="form.controls.current">
          <input pInputText id="password-current" type="password" formControlName="current"
            autocomplete="current-password" maxlength="256" />
        </app-form-field>
        <app-form-field [error]="fieldErrors.of('next')" [label]="ui.PASSWORD_NEW" for="password-next" [control]="form.controls.next">
          <input pInputText id="password-next" type="password" formControlName="next"
            autocomplete="new-password" minlength="15" maxlength="256" />
        </app-form-field>
        <app-form-field [label]="ui.PASSWORD_CONFIRM" for="password-confirm" [control]="form.controls.confirm" [error]="mismatch()">
          <input pInputText id="password-confirm" type="password" formControlName="confirm"
            autocomplete="new-password" maxlength="256" />
        </app-form-field>
        @if (error()) {
          <p-message severity="error" role="alert">{{ error() }}</p-message>
        }
        <div class="form-actions">
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="close()" />
          <p-button type="submit" [label]="ui.PASSWORD_SAVE" [loading]="saving()" />
        </div>
      </form>
    </p-dialog>
  `,
})
export class ChangePasswordDialogComponent {
  private readonly session = inject(SessionService);
  readonly ui = SHELL_UI;
  readonly visible = model(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly mismatch = signal<string | null>(null);
  readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    next: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(15)] }),
    confirm: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form], { actual: 'current', nueva: 'next' });

  async submit(): Promise<void> {
    const { current, next, confirm } = this.form.getRawValue();
    if (this.saving()) return;
    this.mismatch.set(this.form.valid && next !== confirm ? this.ui.PASSWORD_MISMATCH : null);
    if (this.form.invalid || next !== confirm) {
      this.form.markAllAsTouched();
      focusFirstError(this.fieldInjector);
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      await this.session.changePassword(current, next);
      this.close();
    } catch (error) {
      if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
      this.error.set(this.ui.PASSWORD_REJECTED);
    } finally {
      this.saving.set(false);
    }
  }

  close(): void {
    this.form.reset();
    this.error.set('');
    this.mismatch.set(null);
    this.visible.set(false);
  }
}
