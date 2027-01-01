import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { switchMap } from 'rxjs';
import { COMPRAS_UI, DISPUTA_UI } from '@core/constants';
import { Disputa, SeguimientoDisputaRequest } from '@core/models';
import { DisputaService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { EvidenciaInputComponent, evidenceOf } from './evidencia-input.component';

@Component({
  selector: 'app-seguimiento-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, MessageModule, TextareaModule, FormFieldComponent,
    EvidenciaInputComponent],
  template: `
    <p-dialog [header]="ui.FOLLOW" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <app-form-field [label]="ui.COMMENT" for="se-comentario" [control]="form.controls.comentario" [error]="errors.of('comentario')"
          [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="se-comentario" formControlName="comentario" rows="3" maxlength="1000"></textarea>
        </app-form-field>
        @if (dispute().estado === 'ABIERTA') {
          <label class="check"><p-checkbox formControlName="enNegociacion" [binary]="true" /> {{ ui.NEGOTIATING }}</label>
        }
        <app-evidencia-input [(file)]="file" [error]="errors.of('evidencia')" />
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.FOLLOW" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    form { display: flex; flex-direction: column; gap: 0.75rem; }
    .check { display: inline-flex; align-items: center; gap: 0.5rem; }
  `,
})
export class SeguimientoDialogComponent {
  private readonly api = inject(DisputaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = DISPUTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly dispute = input.required<Disputa>();
  readonly saved = output<Disputa>();
  readonly stale = output<void>();
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly file = signal<File | null>(null);

  readonly form = new FormGroup({
    comentario: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    enNegociacion: new FormControl(false, { nonNullable: true }),
  });
  readonly errors = serverFieldErrors([this.form]);

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    const { comentario, enNegociacion } = this.form.getRawValue();
    evidenceOf(this.file()).pipe(
      switchMap(evidencia => {
        const request: SeguimientoDisputaRequest = {
          version: this.dispute().version, comentario: comentario.trim(),
          ...(enNegociacion ? { enNegociacion } : {}),
          ...(evidencia ? { evidencia } : {}),
        };
        return this.api.seguir(this.dispute().id, request, this.submission.keyFor(request));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: dispute => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(dispute);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (this.errors.show(err)) focusFirstError(this.injector);
        else this.error.set(serverDetail(err) || (err as { message?: string }).message || this.ui.SAVE_ERROR);
        if (err.status === 409) this.stale.emit();
      },
    });
  }
}
