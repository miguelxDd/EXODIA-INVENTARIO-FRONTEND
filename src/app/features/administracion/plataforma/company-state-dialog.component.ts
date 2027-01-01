import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators, type ValidatorFn } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { PLATFORM_UI } from '@core/constants/plataforma.constants';
import { PlataformaService } from '@core/services/plataforma.service';
import { readApiError } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { adminErrorMessage } from '../admin-errors';

export type StateAction = 'suspender' | 'reactivar' | 'baja';

export interface StateTarget {
  id: number;
  codigo: string;
  razonSocial: string;
  version: number;
}

const UI = PLATFORM_UI.ACTIONS_STATE;

/** Suspends, reactivates or closes a company; closing asks to type its code. */
@Component({
  selector: 'app-company-state-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="copy().TITLE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-sm"
      [closable]="!saving()" [closeOnEscape]="!saving()">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <p>{{ copy().TEXT(company().razonSocial) }}</p>
        @if (error()) { <p-message class="form-alert" severity="error" role="alert" [text]="error()" /> }
        <app-form-field [label]="ui.REASON" for="state-reason" [control]="form.controls.motivo" [hint]="ui.REASON_HELP"
          [error]="fieldErrors.of('motivo')">
          <textarea id="state-reason" pTextarea formControlName="motivo" rows="3" maxlength="200"></textarea>
        </app-form-field>
        @if (action() === 'baja') {
          <app-form-field [label]="ui.CONFIRM_CODE(company().codigo)" for="state-code" [control]="form.controls.confirmacion"
            [error]="fieldErrors.of('confirmacion')" [messages]="{ mismatch: ui.CODE_MISMATCH }">
            <input pInputText id="state-code" formControlName="confirmacion" autocomplete="off" maxlength="20" />
          </app-form-field>
        }
        <button type="submit" class="sr-only" tabindex="-1">{{ copy().CONFIRM }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="ui.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="closed.emit()" />
        <p-button [label]="copy().CONFIRM" [severity]="action() === 'reactivar' ? 'primary' : 'danger'"
          [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class CompanyStateDialogComponent implements OnInit {
  private readonly service = inject(PlataformaService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly company = input.required<StateTarget>();
  readonly action = input.required<StateAction>();
  readonly done = output<string>();
  /** The company changed or no longer admits the action: the caller reads it again. */
  readonly stale = output<string>();
  readonly closed = output<void>();

  readonly ui = UI;
  readonly copy = computed(() => UI[this.action()]);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(200)] }),
    confirmacion: new FormControl('', { nonNullable: true }),
  });
  readonly fieldErrors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    if (this.action() !== 'baja') return;
    const matches: ValidatorFn = control =>
      control.value.trim() === this.company().codigo ? null : { mismatch: true };
    this.form.controls.confirmacion.addValidators([Validators.required, matches]);
    this.form.controls.confirmacion.updateValueAndValidity();
  }

  submit(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { id, version, razonSocial } = this.company();
    const { motivo, confirmacion } = this.form.getRawValue();
    const action = this.action();
    const request = action === 'suspender' ? this.service.suspend(id, motivo.trim(), version)
      : action === 'reactivar' ? this.service.reactivate(id, motivo.trim(), version)
        : this.service.close(id, motivo.trim(), version, confirmacion.trim());
    this.saving.set(true);
    this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.done.emit(UI[action].DONE(razonSocial));
      },
      error: error => {
        this.saving.set(false);
        const code = readApiError(error).codigo ?? '';
        if (UI.STALE[code]) return this.stale.emit(UI.STALE[code]);
        if (this.fieldErrors.show(error)) focusFirstError(this.injector);
        this.error.set(code === 'CFG-043' ? UI.OWNER : adminErrorMessage(error, UI.ERROR));
      },
    });
  }
}
