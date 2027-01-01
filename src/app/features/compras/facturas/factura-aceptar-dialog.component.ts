import { ChangeDetectionStrategy, Component, Injector, effect, inject, input, model, output, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { ACEPTAR_UI, COMPRAS_UI, FACTURA_UI } from '@core/constants';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';

export interface Acceptance {
  readonly comentario: string;
  readonly autorizaCantidad?: boolean;
}

@Component({
  selector: 'app-factura-aceptar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="heading()" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <p>{{ help() }}</p>
        @if (quantity()) {
          <app-form-field [label]="ui.QUANTITY_TITLE" for="fa-autoriza" [hint]="ui.QUANTITY_HINT" [control]="form.controls.autoriza"
            [messages]="{ required: ui.QUANTITY_REQUIRED }">
            <div class="check">
              <p-checkbox inputId="fa-autoriza" formControlName="autoriza" [binary]="true" />
              <label for="fa-autoriza">{{ ui.QUANTITY_LABEL }}</label>
            </div>
          </app-form-field>
        }
        <app-form-field [label]="ui.COMMENT" for="fa-comentario" [control]="form.controls.comentario"
          [messages]="{ required: ui.COMMENT_REQUIRED, blank: ui.COMMENT_REQUIRED }">
          <textarea pTextarea id="fa-comentario" formControlName="comentario" rows="3" maxlength="500"></textarea>
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="accept" icon="pi pi-check" [loading]="busy()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.check { display: flex; align-items: flex-start; gap: 0.5rem; } .check p-checkbox { flex-shrink: 0; }`,
})
export class FacturaAceptarDialogComponent {
  private readonly injector = inject(Injector);

  readonly visible = model(false);
  readonly heading = input.required<string>();
  readonly help = input.required<string>();
  /** The invoice charges more units than received or ordered: paying them needs an explicit yes. */
  readonly quantity = input(false);
  readonly busy = input(false);
  readonly confirmed = output<Acceptance>();

  readonly ui = ACEPTAR_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly accept = FACTURA_UI.DETAIL.ACCEPT;
  readonly form = new FormGroup({
    autoriza: new FormControl(false, { nonNullable: true }),
    comentario: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(500)] }),
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const quantity = this.quantity();
      untracked(() => {
        const authorize = this.form.controls.autoriza;
        authorize.setValidators(quantity ? Validators.requiredTrue : null);
        this.form.reset();
      });
    });
  }

  submit(): void {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const comentario = this.form.controls.comentario.value.trim();
    this.confirmed.emit(this.quantity() ? { comentario, autorizaCantidad: true } : { comentario });
  }
}
