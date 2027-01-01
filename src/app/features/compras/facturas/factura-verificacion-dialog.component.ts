import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Observable, map, of, switchMap } from 'rxjs';
import { COMPRAS_UI, FISCAL_UI } from '@core/constants';
import { Factura, ResultadoVerificacion, VerificacionFiscalRequest } from '@core/models';
import { FacturaProveedorService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from '../ordenes/orden-utils';

// Windows may report no type at all for a .json, so the extension decides.
const TYPES: Readonly<Record<string, string>> = {
  pdf: 'application/pdf', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
};
export const MAX_ATTACHMENT = 2 * 1024 * 1024;

const typeOf = (file: File) => TYPES[file.name.split('.').pop()!.toLowerCase()];

function attachmentRules(control: AbstractControl<File | null>): ValidationErrors | null {
  const file = control.value;
  if (!file) return null;
  if (!typeOf(file)) return { type: true };
  return file.size === 0 || file.size > MAX_ATTACHMENT ? { size: true } : null;
}

const base64 = (file: File) => new Observable<string>(subscriber => {
  const reader = new FileReader();
  reader.onload = () => {
    subscriber.next(String(reader.result).split(',')[1] ?? '');
    subscriber.complete();
  };
  reader.onerror = () => subscriber.error({ message: FISCAL_UI.ATTACHMENT_READ });
  reader.readAsDataURL(file);
});

@Component({
  selector: 'app-factura-verificacion-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, SelectModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="ui.DIALOG_TITLE(invoice().numero)" [visible]="visible()" (visibleChange)="close()" [modal]="true"
      [closable]="!saving()" [draggable]="false" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" role="alert" /> }
        <app-form-field [label]="ui.RESULT" for="fv-resultado" [control]="form.controls.resultado"
          [messages]="{ required: ui.RESULT_REQUIRED }" [error]="fieldErrors.of('resultado') ?? resultError()">
          <p-select inputId="fv-resultado" formControlName="resultado" [options]="$any(ui.RESULTS)" optionLabel="label"
            optionValue="value" [placeholder]="ui.RESULT_PLACEHOLDER" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.NOTE" for="fv-nota" [hint]="ui.NOTE_HINT" [control]="form.controls.nota"
          [messages]="{ required: ui.NOTE_REQUIRED, blank: ui.NOTE_REQUIRED }" [error]="fieldErrors.of('nota')">
          <textarea pTextarea id="fv-nota" formControlName="nota" rows="3" maxlength="500"></textarea>
        </app-form-field>
        <app-form-field [label]="ui.ATTACHMENT" for="fv-adjunto" [hint]="ui.ATTACHMENT_HINT" [control]="form.controls.adjunto"
          [messages]="{ type: ui.ATTACHMENT_TYPE, size: ui.ATTACHMENT_SIZE }"
          [error]="fieldErrors.of('adjunto') ?? fieldErrors.of('adjunto.contenido')">
          <input id="fv-adjunto" type="file" accept=".pdf,.json,.png,.jpg,.jpeg" (change)="pick($event)" />
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="close()" />
        <p-button type="button" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class FacturaVerificacionDialogComponent {
  private readonly invoices = inject(FacturaProveedorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly invoice = input.required<Factura>();
  readonly visible = model(false);
  readonly saved = output<Factura>();
  /** The invoice changed meanwhile: the page explains it and reads it again. */
  readonly stale = output<void>();

  readonly ui = FISCAL_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly saving = signal(false);
  private readonly failure = signal<UiError | null>(null);
  readonly form = new FormGroup({
    resultado: new FormControl<ResultadoVerificacion | null>(null, Validators.required),
    nota: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(500)] }),
    adjunto: new FormControl<File | null>(null, attachmentRules),
  });
  readonly fieldErrors = serverFieldErrors([this.form]);
  // A wrong issuer, receiver or environment names no field, but the result is what has to change.
  readonly resultError = computed(() => {
    const failure = this.failure();
    return failure && readApiError(failure).codigo === 'COM-FAC-016' ? serverDetail(failure) : null;
  });
  readonly error = computed(() => {
    const failure = this.failure();
    if (!failure || this.resultError()) return null;
    return serverDetail(failure) || failure.message || this.ui.ERROR;
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.failure.set(null));
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset();
        this.failure.set(null);
      });
    });
  }

  pick(event: Event): void {
    const control = this.form.controls.adjunto;
    control.setValue((event.target as HTMLInputElement).files?.[0] ?? null);
    control.markAsTouched();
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
    const { resultado, nota, adjunto } = this.form.getRawValue();
    const request: VerificacionFiscalRequest = { version: this.invoice().version, resultado: resultado!, nota: nota.trim() };
    this.saving.set(true);
    this.failure.set(null);
    (adjunto ? base64(adjunto).pipe(map(contenido => ({ ...request, adjunto: { nombre: adjunto.name, tipo: typeOf(adjunto), contenido } })))
      : of(request)).pipe(
      switchMap(body => this.invoices.verificarFiscal(this.invoice().id, body)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: invoice => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(invoice);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        const code = readApiError(err).codigo;
        if (err.status === 409 && code !== 'COM-FAC-016') {
          this.visible.set(false);
          this.stale.emit();
          return;
        }
        if (this.fieldErrors.show(err)) {
          focusFirstError(this.injector);
        } else {
          this.failure.set(err);
        }
      },
    });
  }
}
