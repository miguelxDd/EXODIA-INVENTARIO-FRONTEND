import { ChangeDetectionStrategy, Component, Injector, effect, inject, input, model, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { NOTIFICACIONES_UI } from '@core/constants';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';

/** Asks why before an action that cannot be undone. */
@Component({
  selector: 'app-motivo-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="heading()" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-sm">
      <form [formGroup]="form" (ngSubmit)="submit()" class="form">
        <p>{{ help() }}</p>
        @if (error()) { <p-message severity="error" role="alert" [text]="error()" /> }
        <app-form-field [label]="ui.LABEL" for="motivo" [control]="form.controls.motivo" [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="motivo" rows="3" formControlName="motivo" [maxlength]="maxLength()"></textarea>
        </app-form-field>
        <button type="submit" class="sr-only">{{ confirmLabel() }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="confirmLabel()" severity="danger" [loading]="busy()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class MotivoDialogComponent {
  private readonly injector = inject(Injector);

  readonly visible = model(false);
  readonly heading = input.required<string>();
  readonly help = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly maxLength = input(400);
  readonly busy = input(false);
  readonly error = input('');
  readonly confirmed = output<string>();

  readonly ui = NOTIFICACIONES_UI.REASON;
  readonly common = NOTIFICACIONES_UI.COMMON;
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
  });

  constructor() {
    effect(() => {
      if (this.visible()) this.form.reset();
    });
  }

  submit(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.confirmed.emit(this.form.controls.motivo.value.trim());
  }
}
