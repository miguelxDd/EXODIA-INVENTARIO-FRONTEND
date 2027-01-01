import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { COMPRAS_UI, NOTA_UI } from '@core/constants';
import { NotaProveedor, NotaProveedorRequest } from '@core/models';
import { NotaProveedorService } from '@core/services';
import { businessNow } from '@core/utils/business-date';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';

const VAT_RATE = 0.13;
const cents = (value: number) => Math.round(value * 100) / 100;

@Component({
  selector: 'app-nota-registrar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, TextareaModule, FormFieldComponent, FechaInicialDirective],
  template: `
    <p-dialog [header]="ui.HEADING(invoiceNumber())" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" class="form" novalidate>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <div class="form-grid form-grid--2">
          <app-form-field [label]="ui.TYPE" for="nt-tipo">
            <p-select inputId="nt-tipo" formControlName="tipo" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.NUMBER" for="nt-numero" [control]="form.controls.numeroDocumento"
            [error]="errors.of('numeroDocumento')" [messages]="{ required: ui.REQUIRED }">
            <input pInputText id="nt-numero" formControlName="numeroDocumento" maxlength="60" />
          </app-form-field>
          <app-form-field [label]="ui.DATE" for="nt-fecha" [control]="form.controls.fechaEmision" [error]="errors.of('fechaEmision')"
            [messages]="{ required: ui.REQUIRED }">
            <p-datepicker appFechaInicial inputId="nt-fecha" formControlName="fechaEmision" dateFormat="dd/mm/yy" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.CODE" for="nt-codigo" [error]="errors.of('codigoGeneracion')">
            <input pInputText id="nt-codigo" formControlName="codigoGeneracion" maxlength="36" />
          </app-form-field>
        </div>
        <fieldset formArrayName="lineas">
          <legend>{{ ui.LINES }}</legend>
          @for (line of lines(); track line.lineaOrdenId; let i = $index) {
            <div [formGroupName]="i">
              <app-form-field [label]="line.label" [for]="'nt-imp-' + i"
                [error]="errors.of('lineas.' + i + '.importe') ?? errors.of('lineas.' + i + '.lineaOrdenId')">
                <p-inputNumber [inputId]="'nt-imp-' + i" formControlName="importe" mode="currency" currency="USD" locale="en-US" [min]="0"
                  (onInput)="suggestVat()" />
              </app-form-field>
            </div>
          }
        </fieldset>
        <app-form-field [label]="ui.VAT" for="nt-iva" [control]="form.controls.iva" [error]="errors.of('iva')">
          <p-inputNumber inputId="nt-iva" formControlName="iva" mode="currency" currency="USD" locale="en-US" [min]="0" />
        </app-form-field>
        <p class="total">{{ ui.TOTAL }}: <strong>{{ total() | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></p>
        <app-form-field [label]="ui.REASON" for="nt-motivo" [control]="form.controls.motivo" [error]="errors.of('motivo')"
          [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="nt-motivo" formControlName="motivo" rows="2" maxlength="500"></textarea>
        </app-form-field>
        <button type="submit" class="sr-only">{{ ui.ADD }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.ADD" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.75rem; }
    legend { font-weight: 600; margin-bottom: 0.5rem; }
    .total { text-align: right; margin: 0; }
  `,
})
export class NotaRegistrarDialogComponent {
  private readonly api = inject(NotaProveedorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = NOTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly invoiceId = input.required<number>();
  readonly invoiceNumber = input.required<string>();
  readonly lines = input.required<readonly { lineaOrdenId: number; label: string }[]>();
  readonly registered = output<NotaProveedor>();

  readonly types = (['05', '06'] as const).map(value => ({ value, label: NOTA_UI.TYPES[value] }));
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly total = signal(0);
  readonly form = new FormGroup({
    tipo: new FormControl<'05' | '06'>('05', { nonNullable: true }),
    numeroDocumento: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    fechaEmision: new FormControl<Date | null>(businessNow(), Validators.required),
    codigoGeneracion: new FormControl('', { nonNullable: true }),
    iva: new FormControl<number | null>(0, [Validators.required, Validators.min(0)]),
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    lineas: new FormArray<FormGroup<{ importe: FormControl<number | null> }>>([]),
  });
  readonly errors = serverFieldErrors([this.form]);

  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.total.set(cents(this.subtotal() + (this.form.controls.iva.value ?? 0))));
  }

  ngOnInit(): void {
    for (const _ of this.lines()) this.form.controls.lineas.push(new FormGroup({ importe: new FormControl<number | null>(null) }));
  }

  suggestVat(): void {
    // After the typed amount reaches the form.
    queueMicrotask(() => this.form.controls.iva.setValue(cents(this.subtotal() * VAT_RATE)));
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
    const v = this.form.getRawValue();
    const sent = v.lineas.flatMap((l, row) => l.importe ? [{ row, importe: l.importe }] : []);
    if (!sent.length) {
      this.error.set(this.ui.NO_AMOUNT);
      return;
    }
    const request: NotaProveedorRequest = {
      tipo: v.tipo,
      numeroDocumento: v.numeroDocumento.trim(),
      fechaEmision: toIsoDate(v.fechaEmision!),
      ...(v.codigoGeneracion.trim() ? { codigoGeneracion: v.codigoGeneracion.trim() } : {}),
      iva: v.iva!,
      motivo: v.motivo.trim(),
      lineas: sent.map(s => ({ lineaOrdenId: this.lines()[s.row].lineaOrdenId, importe: s.importe })),
    };
    const serialized = JSON.stringify(request);
    if (serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.saving.set(true);
    this.api.registrar(this.invoiceId(), request, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: note => {
        this.saving.set(false);
        this.visible.set(false);
        this.registered.emit(note);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err, { lineas: sent.map(s => s.row) })) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  private subtotal(): number {
    return cents(this.form.controls.lineas.getRawValue().reduce((sum, l) => sum + (l.importe ?? 0), 0));
  }
}
