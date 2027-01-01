import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { COMPRAS_UI, CONTRATO_UI } from '@core/constants';
import { Adenda, AdendaRequest, ContratoSuministro } from '@core/models';
import { ContratoSuministroService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';
import { ContratoLineaForm, ContratoLineasComponent, contratoLineasBody } from './contrato-lineas.component';

@Component({
  selector: 'app-contrato-adenda-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, MessageModule, TextareaModule,
    FormFieldComponent, ContratoLineasComponent],
  template: `
    <p-dialog [header]="ui.ADDENDA.HEADING(contract().numero)" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-lg">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        <p class="muted">{{ ui.ADDENDA.HELP }}</p>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <app-form-field [label]="ui.ADDENDA.REASON" for="ad-motivo" [control]="form.controls.motivo" [error]="errors.of('motivo')"
          [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="ad-motivo" formControlName="motivo" rows="2" maxlength="500"></textarea>
        </app-form-field>
        <div class="form-grid form-grid--2">
          <app-form-field [label]="ui.ADDENDA.NEW_CAP" for="ad-techo" [error]="errors.of('techoMonto')">
            <p-inputNumber inputId="ad-techo" formControlName="techoMonto" mode="currency" currency="USD" locale="en-US" [min]="0" />
          </app-form-field>
          <app-form-field [label]="ui.ADDENDA.NEW_END" for="ad-fin" [error]="errors.of('fechaFin')">
            <p-datepicker inputId="ad-fin" formControlName="fechaFin" dateFormat="dd/mm/yy" [showClear]="true" appendTo="body" />
          </app-form-field>
        </div>
        @if (errors.of('lineas')) { <p-message severity="error" [text]="errors.of('lineas')!" role="alert" /> }
        <app-contrato-lineas [lines]="form.controls.lineas" [errors]="errors" prefix="ad" />
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.ADDENDA.SEND" icon="pi pi-send" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.muted { color: var(--p-text-muted-color); }`,
})
export class ContratoAdendaDialogComponent {
  private readonly api = inject(ContratoSuministroService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = CONTRATO_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly contract = input.required<ContratoSuministro>();
  readonly proposed = output<Adenda[]>();
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    techoMonto: new FormControl<number | null>(null),
    fechaFin: new FormControl<Date | null>(null),
    lineas: new FormArray<ContratoLineaForm>([]),
  });
  readonly errors = serverFieldErrors([this.form]);

  request(): AdendaRequest | null {
    const v = this.form.getRawValue();
    const lineas = contratoLineasBody(this.form.controls.lineas);
    if (v.techoMonto === null && !v.fechaFin && !lineas.length) return null;
    return {
      version: this.contract().version,
      motivo: v.motivo.trim(),
      ...(v.techoMonto === null ? {} : { techoMonto: v.techoMonto }),
      ...(v.fechaFin ? { fechaFin: toIsoDate(v.fechaFin) } : {}),
      ...(lineas.length ? { lineas } : {}),
    };
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const request = this.request();
    if (!request) {
      this.error.set(this.ui.ADDENDA.NOTHING);
      return;
    }
    this.saving.set(true);
    this.api.proponerAdenda(this.contract().id, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: addenda => {
        this.saving.set(false);
        this.visible.set(false);
        this.proposed.emit(addenda);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err)) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }
}
