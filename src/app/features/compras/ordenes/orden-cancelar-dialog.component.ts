import { ChangeDetectionStrategy, Component, DestroyRef, Injector, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { COMPRAS_UI } from '@core/constants';
import { OrdenCompra } from '@core/models';
import { OrdenCompraService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from './orden-utils';

@Component({
  selector: 'app-orden-cancelar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="ui.CANCEL_TITLE(order().numero)" [visible]="visible()" (visibleChange)="close()" [modal]="true"
      [closable]="!saving()" [draggable]="false" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" role="alert" /> }
        <p>{{ ui.CONFIRM_CANCEL }}</p>
        <app-form-field [error]="fieldErrors.of('motivo')" [label]="ui.CANCEL_REASON" for="cancel-reason" [control]="form.controls.motivo">
          <textarea pTextarea id="cancel-reason" formControlName="motivo" rows="3" maxlength="500"></textarea>
        </app-form-field>
        <button type="submit" class="sr-only">{{ ui.CANCEL_ORDER }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CONFIRM_KEEP" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="close()" />
        <p-button type="button" [label]="ui.CANCEL_ORDER" icon="pi pi-times" severity="danger" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class OrdenCancelarDialogComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly order = input.required<OrdenCompra>();
  readonly visible = model(false);
  readonly cancelled = output<OrdenCompra>();
  /** A 409: the page explains it and reads the order again. */
  readonly rejected = output<UiError>();

  readonly ui = COMPRAS_UI.DETAIL;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(500)] }),
  });
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset();
        this.error.set(null);
      });
    });
  }

  close(): void {
    if (!this.saving()) this.visible.set(false);
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.ordenes.cancelar(this.order().id, this.form.controls.motivo.value.trim())
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: order => {
          this.done();
          this.cancelled.emit(order);
        },
        error: (err: UiError) => {
          if (err.status === 409) {
            this.done();
            this.rejected.emit(err);
            return;
          }
          this.saving.set(false);
          if (this.fieldErrors.show(err)) {
            focusFirstError(this.injector);
          } else {
            this.error.set(serverDetail(err) || this.ui.CANCEL_ERROR);
          }
        },
      });
  }

  private done(): void {
    this.saving.set(false);
    this.visible.set(false);
  }
}
