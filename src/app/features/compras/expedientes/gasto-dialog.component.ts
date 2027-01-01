import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { COMPRAS_UI, EXPEDIENTE_UI } from '@core/constants';
import { BaseDistribucion, ClaseDocumentoGasto, Expediente, GastoImportacionRequest, TipoGastoImportacion } from '@core/models';
import { ExpedienteImportacionService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, failureText, toIsoDate } from '../ordenes/orden-utils';

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map(value => ({ value, label: labels[value] }));

/** The document the server assumes when none is chosen. */
export const usualClass = (type: TipoGastoImportacion, vat: number): ClaseDocumentoGasto =>
  type === 'DAI' || type === 'ARANCEL' ? 'DUCA' : vat > 0 ? 'CCF' : 'OTRO';

@Component({
  selector: 'app-gasto-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, FormFieldComponent, TerceroPickerComponent],
  template: `
    <p-dialog [header]="e.NEW" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
        <div class="form-grid form-grid--2">
          <app-form-field [label]="e.TYPE" for="ga-tipo" [control]="form.controls.tipo" [error]="errors.of('tipo')"
            [messages]="{ required: ui.REQUIRED }">
            <p-select inputId="ga-tipo" formControlName="tipo" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="e.SUPPLIER" for="ga-proveedor" [control]="form.controls.proveedorId"
            [hint]="documentClass() === 'DUCA' ? e.SUPPLIER_HINT : ''" [error]="errors.of('proveedorId')"
            [messages]="{ required: ui.REQUIRED }">
            <app-tercero-picker inputId="ga-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
          </app-form-field>
          <app-form-field [label]="e.CLASS" for="ga-clase" [control]="form.controls.claseDocumento"
            [error]="errors.of('claseDocumento')" [messages]="{ required: ui.REQUIRED }">
            <p-select inputId="ga-clase" formControlName="claseDocumento" [options]="classes" optionLabel="label" optionValue="value"
              appendTo="body" />
          </app-form-field>
          <app-form-field [label]="e.DOCUMENT" for="ga-documento" [control]="form.controls.numeroDocumento"
            [error]="errors.of('numeroDocumento')" [messages]="{ required: ui.REQUIRED }">
            <input pInputText id="ga-documento" formControlName="numeroDocumento" maxlength="60" />
          </app-form-field>
          <app-form-field [label]="e.DATE" for="ga-fecha" [hint]="e.DATE_HINT" [control]="form.controls.fecha"
            [error]="errors.of('fecha')" [messages]="{ required: ui.REQUIRED }">
            <p-datepicker inputId="ga-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" [maxDate]="today"
              appendTo="body" />
          </app-form-field>
          <app-form-field [label]="e.CREDIT_DAYS" for="ga-dias" [control]="form.controls.diasCredito"
            [error]="errors.of('diasCredito')" [messages]="{ min: e.RANGE_DAYS, max: e.RANGE_DAYS }">
            <p-inputNumber inputId="ga-dias" formControlName="diasCredito" [useGrouping]="false" />
          </app-form-field>
          <app-form-field [label]="e.AMOUNT" for="ga-importe" [control]="form.controls.importe" [error]="errors.of('importe')"
            [messages]="{ required: ui.REQUIRED, min: ui.POSITIVE }">
            <p-inputNumber inputId="ga-importe" formControlName="importe" mode="currency" currency="USD" [min]="0" />
          </app-form-field>
          <app-form-field [label]="e.VAT" for="ga-iva" [error]="errors.of('iva')">
            <p-inputNumber inputId="ga-iva" formControlName="iva" mode="currency" currency="USD" [min]="0" />
          </app-form-field>
          @if (needsVatBase()) {
            <app-form-field [label]="e.VAT_BASE" for="ga-base-iva" [hint]="e.VAT_BASE_HINT" [control]="form.controls.baseIva"
              [error]="errors.of('baseIva')" [messages]="{ required: ui.REQUIRED, min: ui.POSITIVE }">
              <p-inputNumber inputId="ga-base-iva" formControlName="baseIva" mode="currency" currency="USD" [min]="0" />
            </app-form-field>
          }
          <app-form-field [label]="e.ALLOCATION" for="ga-reparto" [error]="errors.of('base')">
            <p-select inputId="ga-reparto" formControlName="base" [options]="bases" optionLabel="label" optionValue="value"
              appendTo="body" />
          </app-form-field>
          <app-form-field [label]="e.SHIPMENT" for="ga-embarque" [error]="errors.of('embarqueId')">
            <p-select inputId="ga-embarque" formControlName="embarqueId" [options]="shipments()" optionLabel="label" optionValue="id"
              [showClear]="true" [placeholder]="e.WHOLE_FILE" appendTo="body" />
          </app-form-field>
          <app-form-field class="wide" [label]="e.DESCRIPTION" for="ga-descripcion" [error]="errors.of('descripcion')">
            <input pInputText id="ga-descripcion" formControlName="descripcion" maxlength="250" />
          </app-form-field>
        </div>
        <div class="check"><p-checkbox inputId="ga-acreditable" formControlName="ivaAcreditable" [binary]="true" />
          <label for="ga-acreditable">{{ e.CREDITABLE }}</label></div>
        <div class="check"><p-checkbox inputId="ga-capitalizable" formControlName="capitalizable" [binary]="true" />
          <label for="ga-capitalizable">{{ e.CAPITALIZABLE }}</label></div>
        <button type="submit" class="sr-only">{{ e.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="e.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.wide { grid-column: 1 / -1; } .check { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.5rem; }`,
})
export class GastoDialogComponent implements OnInit {
  private readonly api = inject(ExpedienteImportacionService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly visible = model(true);
  readonly file = input.required<Expediente>();
  readonly saved = output<Expediente>();

  readonly ui = EXPEDIENTE_UI;
  readonly e = EXPEDIENTE_UI.EXPENSES;
  readonly common = COMPRAS_UI.COMMON;
  readonly today = new Date();
  readonly types = options<TipoGastoImportacion>(EXPEDIENTE_UI.EXPENSES.TYPES);
  readonly classes = options<ClaseDocumentoGasto>(EXPEDIENTE_UI.EXPENSES.CLASSES);
  readonly bases = options<BaseDistribucion>(EXPEDIENTE_UI.EXPENSES.BASES);
  readonly shipments = computed(() => this.file().embarques
    .filter(s => s.estado !== 'CANCELADO').map(s => ({ id: s.id, label: EXPEDIENTE_UI.SHIPMENT.TITLE(s.numero) })));

  readonly form = new FormGroup({
    tipo: new FormControl<TipoGastoImportacion | null>(null, Validators.required),
    proveedorId: new FormControl<number | null>(null, Validators.required),
    claseDocumento: new FormControl<ClaseDocumentoGasto | null>(null, Validators.required),
    numeroDocumento: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    fecha: new FormControl<Date | null>(new Date(), Validators.required),
    diasCredito: new FormControl<number | null>(null, [Validators.min(0), Validators.max(365)]),
    importe: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    iva: new FormControl<number | null>(null),
    baseIva: new FormControl<number | null>(null),
    base: new FormControl<BaseDistribucion>('VALOR', { nonNullable: true }),
    embarqueId: new FormControl<number | null>(null),
    descripcion: new FormControl('', { nonNullable: true }),
    ivaAcreditable: new FormControl(true, { nonNullable: true }),
    capitalizable: new FormControl(true, { nonNullable: true }),
  });
  readonly errors = serverFieldErrors([this.form]);
  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly documentClass = computed(() => this.values().claseDocumento ?? null);
  readonly needsVatBase = computed(() => this.documentClass() === 'DUCA' && (this.values().iva ?? 0) > 0);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const { tipo, iva, claseDocumento, baseIva } = this.form.controls;
    const suggest = () => {
      if (tipo.value && claseDocumento.pristine) claseDocumento.setValue(usualClass(tipo.value, iva.value ?? 0));
    };
    tipo.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(suggest);
    iva.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(suggest);
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => {
      const required = v.claseDocumento === 'DUCA' && (v.iva ?? 0) > 0;
      baseIva.setValidators(required ? [Validators.required, Validators.min(0.01)] : null);
      baseIva.updateValueAndValidity({ emitEvent: false });
    });
  }

  request(): GastoImportacionRequest {
    const v = this.form.getRawValue();
    return {
      tipo: v.tipo!, proveedorId: v.proveedorId!, claseDocumento: v.claseDocumento!, numeroDocumento: v.numeroDocumento.trim(),
      fecha: toIsoDate(v.fecha!), importe: v.importe!, base: v.base, ivaAcreditable: v.ivaAcreditable,
      capitalizable: v.capitalizable,
      ...(v.iva ? { iva: v.iva } : {}),
      ...(v.claseDocumento === 'DUCA' && v.iva && v.baseIva ? { baseIva: v.baseIva } : {}),
      ...(v.diasCredito ? { diasCredito: v.diasCredito } : {}),
      ...(v.embarqueId === null ? {} : { embarqueId: v.embarqueId }),
      ...(v.descripcion.trim() ? { descripcion: v.descripcion.trim() } : {}),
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
    this.saving.set(true);
    this.api.registrarGasto(this.file().id, request, this.submission.keyFor({ file: this.file().id, request }))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: file => {
          this.saving.set(false);
          this.saved.emit(file);
        },
        error: (err: UiError) => {
          this.saving.set(false);
          if (this.errors.show(err)) focusFirstError(this.injector);
          else this.error.set(failureText(err, this.ui.SAVE_ERROR));
        },
      });
  }
}
