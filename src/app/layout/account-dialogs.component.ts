import { ChangeDetectionStrategy, Component, inject, model, signal, input, Injector } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SHELL_UI } from '@core/constants';
import { SessionService } from '@core/services';
import type { FactorMfa } from '@core/models/cuenta.model';
import { MfaStepComponent } from '@shared/components/mfa-step/mfa-step.component';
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

@Component({
  selector: 'app-switch-company-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, MfaStepComponent, ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, SelectModule],
  template: `
    <p-dialog [header]="ui.ACCOUNT_SWITCH" [visible]="visible()" (visibleChange)="close()" (onShow)="load()"
      [modal]="true" [draggable]="false" styleClass="dialog-sm">
      @if (session.mfaPending()) {
        <app-mfa-step idPrefix="switch" [loading]="saving()" [error]="session.notice()"
          (verify)="verify($event)" (cancelled)="session.cancelMfa()" />
      } @else {
      <form [formGroup]="form" (ngSubmit)="submit()" class="form">
        <p class="field-hint">{{ ui.SWITCH_HINT }}</p>
        <app-form-field [label]="ui.SWITCH_COMPANY" for="switch-company" [control]="form.controls.company">
          <p-select inputId="switch-company" formControlName="company" [options]="options()" optionLabel="label"
            optionValue="value" [loading]="loading()" appendTo="body" />
        </app-form-field>
        <app-form-field [label]="ui.SWITCH_PASSWORD" for="switch-password" [control]="form.controls.password">
          <input pInputText id="switch-password" type="password" formControlName="password"
            autocomplete="current-password" maxlength="256" />
        </app-form-field>
        @if (error()) {
          <p-message severity="error" role="alert">{{ error() }}</p-message>
        }
        <div class="form-actions">
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="close()" />
          <p-button type="submit" [label]="ui.SWITCH_SUBMIT" [loading]="saving()" />
        </div>
      </form>
      }
    </p-dialog>
  `,
})
export class SwitchCompanyDialogComponent {
  readonly session = inject(SessionService);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  readonly ui = SHELL_UI;
  readonly visible = model(false);
  readonly preferred = input<number | null>(null);
  readonly returnUrl = input('/inicio');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly options = signal<{ label: string; value: number }[]>([]);
  readonly form = new FormGroup({
    company: new FormControl<number | null>(null, { validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const current = this.session.companyId();
      const companies = await this.session.companies();
      this.options.set(companies.filter(c => c.id !== current).map((c, i) => ({
        label: c.codigo && c.nombre ? `${c.codigo} · ${c.nombre}` : this.ui.OTHER_COMPANY(i + 1), value: c.id,
      })));
      const preferred = this.preferred();
      if (preferred !== null) this.form.controls.company.setValue(preferred);
    } catch {
      this.error.set(this.ui.SWITCH_LOADING_ERROR);
    } finally {
      this.loading.set(false);
    }
  }

  async submit(): Promise<void> {
    const { company, password } = this.form.getRawValue();
    if (this.saving()) return;
    if (this.form.invalid || company === null) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    const success = await this.session.login(this.session.username(), password, company);
    this.saving.set(false);
    this.form.controls.password.reset();
    await this.finish(success);
  }

  async verify(factor: FactorMfa): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    const success = await this.session.completeMfa(factor);
    this.saving.set(false);
    await this.finish(success);
  }

  private async finish(success: boolean): Promise<void> {
    if (this.session.mfaPending()) {
      this.error.set('');
      return;
    }
    if (!success) {
      this.error.set(this.session.notice());
      return;
    }
    this.close();
    await this.router.navigateByUrl(this.returnUrl(), { replaceUrl: true });
  }

  close(): void {
    this.session.cancelMfa();
    this.form.reset();
    this.error.set('');
    this.visible.set(false);
  }
}
