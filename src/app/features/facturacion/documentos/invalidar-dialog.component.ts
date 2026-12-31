import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { map, startWith } from 'rxjs';
import { CANCELLATION_TYPES, DOCUMENT_ID_TYPES, FACTURACION_UI } from '@core/constants';
import { DteResponse, InvalidacionRequest } from '@core/models';
import { DteService } from '@core/services';

type PersonGroup = FormGroup<{
  nombre: FormControl<string>;
  tipoDocumento: FormControl<string>;
  numDocumento: FormControl<string>;
}>;

import { CredentialsNoticeComponent, isCredentialsMissing } from '../credentials-notice.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

@Component({
  selector: 'app-invalidar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [FormFieldComponent, ReactiveFormsModule, DialogModule, ButtonModule, InputTextModule, SelectModule, TextareaModule, MessageModule, ConfirmDialogModule, CredentialsNoticeComponent],
  template: `
    <p-confirmDialog key="invalidate" />
    <p-dialog
      [header]="ui.INVALIDATE_TITLE"
      [visible]="visible()"
      (visibleChange)="!$event && cancel()"
      [modal]="true"
      [draggable]="false"
      styleClass="dialog-md"
    >
      <form [formGroup]="form" (ngSubmit)="confirm()" class="form" novalidate>
        <p-message severity="warn" [text]="ui.INVALIDATE_WARNING" />
        @if (credentialsMissing()) {
          <app-credentials-notice />
        } @else if (error()) {
          <p-message class="form-alert" severity="error" [text]="error()" />
        }
        <div class="form-grid">
          <app-form-field [error]="fieldErrors.of('tipoAnulacion')" [label]="ui.CANCEL_TYPE" for="inv-type">
            <p-select inputId="inv-type" formControlName="tipoAnulacion" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          @if (needsReplacement()) {
            <app-form-field [label]="ui.REPLACEMENT_CODE" for="inv-replacement" [control]="form.controls.codigoGeneracionR" [required]="true" [error]="fieldErrors.of('codigoGeneracionR') ?? (showError('codigoGeneracionR') ? form_.REQUIRED : null)">
              <input id="inv-replacement" pInputText formControlName="codigoGeneracionR" autocomplete="off" />
            </app-form-field>
          }
          <app-form-field [error]="fieldErrors.of('motivoAnulacion')" class="span-full" [label]="ui.CANCEL_REASON" for="inv-reason">
            <textarea id="inv-reason" pTextarea rows="2" formControlName="motivoAnulacion"></textarea>
          </app-form-field>
        </div>
        @for (person of persons; track person.key) {
          <fieldset class="form-fieldset" [formGroupName]="person.key">
            <legend>{{ person.label }}</legend>
            <div class="form-grid">
              <app-form-field [error]="fieldErrors.of('nombre')" class="span-full" [label]="ui.PERSON_NAME" [for]="person.key + '-name'" [control]="form.get(person.key + '.nombre')">
                <input [id]="person.key + '-name'" pInputText formControlName="nombre" autocomplete="off" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('tipoDocumento')" [label]="ui.PERSON_DOC_TYPE" [for]="person.key + '-type'">
                <p-select [inputId]="person.key + '-type'" formControlName="tipoDocumento" [options]="docTypes" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('numDocumento')" [label]="ui.PERSON_DOC_NUMBER" [for]="person.key + '-number'" [control]="form.get(person.key + '.numDocumento')">
                <input [id]="person.key + '-number'" pInputText formControlName="numDocumento" autocomplete="off" />
              </app-form-field>
            </div>
          </fieldset>
        }
      </form>
      <ng-template #footer>
        <p-button [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="cancel()" />
        <p-button [label]="ui.INVALIDATE_SUBMIT" severity="danger" icon="pi pi-ban" [loading]="saving()" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
})
export class InvalidarDialogComponent {
  private readonly dte = inject(DteService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly document = input.required<DteResponse>();
  readonly visible = input(false);
  readonly closed = output<void>();
  readonly invalidated = output<DteResponse>();

  protected readonly ui = FACTURACION_UI.DOCUMENTS;
  protected readonly form_ = FACTURACION_UI.FORM;
  protected readonly types = CANCELLATION_TYPES;
  protected readonly docTypes = DOCUMENT_ID_TYPES;
  protected readonly persons = [
    { key: 'responsable', label: this.ui.RESPONSIBLE },
    { key: 'solicitante', label: this.ui.REQUESTER },
  ] as const;
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly credentialsMissing = signal(false);
  protected readonly submitted = signal(false);

  protected readonly form = new FormGroup({
    tipoAnulacion: new FormControl(2, { nonNullable: true }),
    motivoAnulacion: new FormControl('', { nonNullable: true }),
    codigoGeneracionR: new FormControl('', { nonNullable: true }),
    responsable: this.person(),
    solicitante: this.person(),
  });

  private readonly typeValue = toSignal(
    this.form.controls.tipoAnulacion.valueChanges.pipe(startWith(2), map(v => v)), { initialValue: 2 });
  protected readonly needsReplacement = computed(() => this.typeValue() === 1);

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.reset();
      }
    });
  }

  protected cancel(): void {
    this.reset();
    this.closed.emit();
  }

  private reset(): void {
    this.form.reset({ tipoAnulacion: 2, responsable: { tipoDocumento: '36' }, solicitante: { tipoDocumento: '36' } });
    this.submitted.set(false);
    this.error.set('');
    this.credentialsMissing.set(false);
  }

  protected showError(path: string): boolean {
    const control = this.form.get(path);
    if (path === 'codigoGeneracionR' && !this.needsReplacement()) {
      return false;
    }
    const required = path === 'codigoGeneracionR' ? !control?.value : control?.invalid;
    return !!required && (this.submitted() || !!control?.touched);
  }

  protected confirm(): void {
    this.submitted.set(true);
    this.error.set('');
    this.credentialsMissing.set(false);
    const value = this.form.getRawValue();
    const missingReplacement = value.tipoAnulacion === 1 && !value.codigoGeneracionR.trim();
    if (this.form.controls.responsable.invalid || this.form.controls.solicitante.invalid || missingReplacement) {
      this.form.markAllAsTouched();
      return;
    }
    this.confirmation.confirm({
      key: 'invalidate',
      header: this.ui.INVALIDATE_TITLE,
      message: this.ui.INVALIDATE_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.INVALIDATE,
      rejectLabel: this.ui.CANCEL,
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.send(value),
    });
  }

  private send(value: ReturnType<typeof this.form.getRawValue>): void {
    const request: InvalidacionRequest = {
      tipoAnulacion: value.tipoAnulacion,
      motivoAnulacion: value.motivoAnulacion.trim() || null,
      codigoGeneracionR: value.tipoAnulacion === 1 ? value.codigoGeneracionR.trim() : null,
      responsable: value.responsable,
      solicitante: value.solicitante,
    };
    this.saving.set(true);
    this.dte.invalidate(this.document().codigoGeneracion, request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.saving.set(false);
          this.reset();
          this.invalidated.emit(result);
        },
        error: (err: { status?: number; userMessage?: string; codigoError?: string | null }) => {
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
          this.credentialsMissing.set(isCredentialsMissing(err));
          this.saving.set(false);
          this.error.set(err.status === 409 && !isCredentialsMissing(err) ? this.ui.INVALIDATE_CONFLICT : err.userMessage || this.ui.INVALIDATE_ERROR);
        },
      });
  }

  private person(): PersonGroup {
    return new FormGroup({
      nombre: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      tipoDocumento: new FormControl('36', { nonNullable: true, validators: [Validators.required] }),
      numDocumento: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    });
  }
}
