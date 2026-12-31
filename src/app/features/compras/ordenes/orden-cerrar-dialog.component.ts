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
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from './orden-utils';
import { serverFieldErrors } from '@core/utils/server-field-errors';

@Component({
  selector: 'app-orden-cerrar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="ui.CLOSE_TITLE(order().numero)" [visible]="visible()" (visibleChange)="close()" [modal]="true"
      [closable]="!saving()" [draggable]="false" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
        <p>{{ ui.CLOSE_CONFIRM }}</p>
        <app-form-field [error]="fieldErrors.of('motivo')" [label]="ui.CLOSE_REASON" for="close-reason" [control]="form.controls.motivo">
          <textarea pTextarea id="close-reason" formControlName="motivo" rows="3" maxlength="500"></textarea>
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="close()" />
        <p-button type="button" [label]="ui.CLOSE_ORDER" icon="pi pi-lock" severity="danger" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class OrdenCerrarDialogComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly order = input.required<OrdenCompra>();
  readonly visible = model(false);
  /** null when the order changed meanwhile and has to be read again. */
  readonly closed = output<OrdenCompra | null>();

  readonly ui = COMPRAS_UI.DETAIL;
  readonly common = COMPRAS_UI.COMMON;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(500)] }),
  });

  private readonly fieldInjector = inject(Injector);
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
    const { id, version } = this.order();
    this.saving.set(true);
    this.error.set(null);
    this.ordenes.cerrar(id, version, this.form.controls.motivo.value.trim())
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: order => this.finish(order),
        error: (err: UiError) => {
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          if (err.status === 409) {
            this.finish(null);
            return;
          }
          this.saving.set(false);
          this.error.set(serverDetail(err) || this.ui.CLOSE_ERROR);
        },
      });
  }

  private finish(order: OrdenCompra | null): void {
    this.saving.set(false);
    this.visible.set(false);
    this.closed.emit(order);
  }
}
