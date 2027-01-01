import { ChangeDetectionStrategy, Component, computed, Injector, inject } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { GASTOS_UI } from '@core/constants';
import { Comprobante, ConceptoGasto } from '@core/models';
import { GastoService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { toIsoDay } from '@core/utils/iso-day';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { notBlank } from '@shared/forms/form-validators';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { businessNow, dayEnd } from '@core/utils/business-date';

const text = (max: number) =>
  new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(max)] });

const voucherGroup = () => new FormGroup({
  tipoDte: new FormControl('01', { nonNullable: true }),
  numeroDocumento: text(60),
  codigoGeneracion: new FormControl('', { nonNullable: true,
    validators: Validators.pattern(/^\s*[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}\s*$/) }),
  fecha: new FormControl<Date | null>(businessNow(), Validators.required),
  proveedorDocumento: text(30),
  proveedorNombre: text(200),
  concepto: new FormControl<ConceptoGasto>('ALIMENTACION', { nonNullable: true }),
  descripcion: text(250),
  neto: new FormControl<number | null>(null, [Validators.required, Validators.min(0.01)]),
  iva: new FormControl<number | null>(null, Validators.min(0)),
  rentaRetenida: new FormControl<number | null>(null, Validators.min(0)),
});

type VoucherGroup = ReturnType<typeof voucherGroup>;

const cents = (value: number | null) => Math.round((value ?? 0) * 100);

@Component({
  selector: 'app-rendicion-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [FundsLookup],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule, MessageModule,
    SelectModule, FormFieldComponent, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div><h1>{{ ui.NEW_REPORT }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/gastos" />
    </div>
    @if (command.error()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    <form class="form surface-panel" [formGroup]="form" (ngSubmit)="save()">
      <div class="form-grid">
        <app-form-field class="span-full" [label]="ui.DESCRIPTION" for="ren-descripcion" [control]="form.controls.descripcion" [error]="command.of('descripcion')">
          <input pInputText id="ren-descripcion" formControlName="descripcion" maxlength="500" />
        </app-form-field>
        <app-form-field [label]="ui.ADVANCE" for="ren-anticipo" [control]="form.controls.anticipoId" [error]="command.of('anticipoId')">
          <p-select inputId="ren-anticipo" formControlName="anticipoId" [options]="advanceOptions()" optionLabel="label"
            optionValue="value" [showClear]="true" [placeholder]="ui.NO_ADVANCE" appendTo="body" />
        </app-form-field>
        <app-form-field [label]="ui.BRANCH" for="ren-sucursal" [control]="form.controls.sucursalId" [error]="command.of('sucursalId')">
          <p-select inputId="ren-sucursal" formControlName="sucursalId" [options]="$any(funds.branches())" optionLabel="label"
            optionValue="value" [showClear]="true" appendTo="body" />
        </app-form-field>
      </div>
      @for (voucher of vouchers.controls; track voucher; let i = $index) {
        <fieldset [formGroup]="voucher">
          <legend>{{ ui.VOUCHER(i + 1) }}</legend>
          <div class="form-grid form-grid--3">
            <app-form-field [label]="ui.DOC_TYPE" [for]="'v-tipo-' + i" [control]="voucher.controls.tipoDte" [error]="command.of('comprobantes.' + i + '.tipoDte')">
              <p-select [inputId]="'v-tipo-' + i" formControlName="tipoDte" [options]="types" optionLabel="label" optionValue="value"
                appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.DOC_NUMBER" [for]="'v-numero-' + i" [control]="voucher.controls.numeroDocumento" [error]="command.of('comprobantes.' + i + '.numeroDocumento')">
              <input pInputText [id]="'v-numero-' + i" formControlName="numeroDocumento" maxlength="60" />
            </app-form-field>
            <app-form-field [label]="ui.CODE" [for]="'v-codigo-' + i" [control]="voucher.controls.codigoGeneracion" [error]="command.of('comprobantes.' + i + '.codigoGeneracion')">
              <input pInputText [id]="'v-codigo-' + i" formControlName="codigoGeneracion" maxlength="36" />
            </app-form-field>
            <app-form-field [label]="ui.DATE" [for]="'v-fecha-' + i" [control]="voucher.controls.fecha" [error]="command.of('comprobantes.' + i + '.fecha')">
              <p-datepicker appFechaInicial [inputId]="'v-fecha-' + i" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true"
                [maxDate]="today" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.SUPPLIER_DOC" [for]="'v-nit-' + i" [control]="voucher.controls.proveedorDocumento" [error]="command.of('comprobantes.' + i + '.proveedorDocumento')">
              <input pInputText [id]="'v-nit-' + i" formControlName="proveedorDocumento" maxlength="30" />
            </app-form-field>
            <app-form-field [label]="ui.SUPPLIER_NAME" [for]="'v-prov-' + i" [control]="voucher.controls.proveedorNombre" [error]="command.of('comprobantes.' + i + '.proveedorNombre')">
              <input pInputText [id]="'v-prov-' + i" formControlName="proveedorNombre" maxlength="200" />
            </app-form-field>
            <app-form-field [label]="ui.CONCEPT" [for]="'v-concepto-' + i" [control]="voucher.controls.concepto" [error]="command.of('comprobantes.' + i + '.concepto')">
              <p-select [inputId]="'v-concepto-' + i" formControlName="concepto" [options]="concepts" optionLabel="label"
                optionValue="value" appendTo="body" />
            </app-form-field>
            <app-form-field class="span-full" [label]="ui.DETAIL" [for]="'v-detalle-' + i" [control]="voucher.controls.descripcion" [error]="command.of('comprobantes.' + i + '.descripcion')">
              <input pInputText [id]="'v-detalle-' + i" formControlName="descripcion" maxlength="250" />
            </app-form-field>
            <app-form-field [label]="ui.NET" [for]="'v-neto-' + i" [control]="voucher.controls.neto" [error]="command.of('comprobantes.' + i + '.neto')">
              <p-inputnumber [inputId]="'v-neto-' + i" formControlName="neto" mode="currency" currency="USD" locale="en-US" [min]="0" />
            </app-form-field>
            <app-form-field [label]="ui.VAT" [for]="'v-iva-' + i" [control]="voucher.controls.iva" [error]="command.of('comprobantes.' + i + '.iva')" [hint]="ui.VAT_HINT">
              <p-inputnumber [inputId]="'v-iva-' + i" formControlName="iva" mode="currency" currency="USD" locale="en-US" [min]="0" />
            </app-form-field>
            <app-form-field [label]="ui.WITHHELD" [for]="'v-renta-' + i" [control]="voucher.controls.rentaRetenida" [error]="command.of('comprobantes.' + i + '.rentaRetenida')"
              [hint]="ui.WITHHELD_HINT">
              <p-inputnumber [inputId]="'v-renta-' + i" formControlName="rentaRetenida" mode="currency" currency="USD" locale="en-US"
                [min]="0" />
            </app-form-field>
          </div>
          @if (vouchers.length > 1) {
            <p-button type="button" [label]="ui.REMOVE_VOUCHER(i + 1)" icon="pi pi-trash" severity="danger" [text]="true"
              (onClick)="vouchers.removeAt(i)" />
          }
        </fieldset>
      }
      <div class="actions surface-panel">
        <p-button type="button" [label]="ui.ADD_VOUCHER" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="add()" />
        <span aria-live="polite">{{ ui.PAID }}: <strong>{{ paid() | usd }}</strong></span>
      </div>
      <div class="form-actions"><p-button type="submit" [label]="ui.SEND" [loading]="command.busy()" /></div>
    </form>
  `,
})
export class RendicionFormPageComponent {
  private readonly api = inject(GastoService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly submission = new IdempotentSubmission();
  private readonly injector = inject(Injector);

  readonly funds = inject(FundsLookup);
  readonly ui = GASTOS_UI;
  readonly types = [...GASTOS_UI.TYPES];
  readonly concepts = Object.entries(GASTOS_UI.CONCEPTS).map(([value, label]) => ({ value, label }));
  readonly today = dayEnd(businessNow());
    readonly vouchers = new FormArray<VoucherGroup>([voucherGroup()]);
  readonly form = new FormGroup({
    descripcion: text(500),
    anticipoId: new FormControl<number | null>(null),
    sucursalId: new FormControl<number | null>(null),
    comprobantes: this.vouchers,
  });
  readonly command = injectCommand(['descripcion', 'anticipoId', 'sucursalId', 'comprobantes.*.tipoDte', 'comprobantes.*.numeroDocumento', 'comprobantes.*.codigoGeneracion', 'comprobantes.*.fecha', 'comprobantes.*.proveedorDocumento', 'comprobantes.*.proveedorNombre', 'comprobantes.*.concepto', 'comprobantes.*.descripcion', 'comprobantes.*.neto', 'comprobantes.*.iva', 'comprobantes.*.rentaRetenida'], this.form);
  private readonly value = toSignal(this.vouchers.valueChanges);

  private readonly delivered = rxResource({ stream: () => this.api.anticipos('ENTREGADO', 0, 100) });
  readonly advanceOptions = computed(() => (this.delivered.hasValue() ? this.delivered.value().contenido : [])
    .filter(a => a.empleadoId === this.session.userId() && a.saldo > 0)
    .map(a => ({ value: a.id, label: this.ui.ADVANCE_OPTION(a.numero, a.saldo.toFixed(2)) })));
  readonly paid = computed(() => {
    this.value();
    return this.vouchers.getRawValue().reduce((sum, v) => sum + cents(v.neto) + cents(v.iva) - cents(v.rentaRetenida), 0) / 100;
  });

  constructor() {
    this.funds.loadRegisters();
  }

  add(): void { this.vouchers.push(voucherGroup()); }

  comprobantes(): Comprobante[] {
    return this.vouchers.getRawValue().map(v => ({
      tipo: v.tipoDte === '14' ? 'SUJETO_EXCLUIDO' : 'DTE_COMPRA',
      tipoDte: v.tipoDte,
      numeroDocumento: v.numeroDocumento.trim(),
      codigoGeneracion: v.codigoGeneracion.trim() || null,
      fecha: toIsoDay(v.fecha!),
      proveedorDocumento: v.proveedorDocumento.trim(),
      proveedorNombre: v.proveedorNombre.trim(),
      concepto: v.concepto,
      descripcion: v.descripcion.trim(),
      neto: v.neto!,
      iva: v.tipoDte === '03' ? v.iva ?? 0 : 0,
      rentaRetenida: v.tipoDte === '14' ? v.rentaRetenida ?? 0 : 0,
    }));
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const body = {
      empleadoId: null, sucursalId: value.sucursalId, anticipoId: value.anticipoId, descripcion: value.descripcion.trim(),
      comprobantes: this.comprobantes(),
    };
    this.command.run(this.api.rendir(body, this.submission.keyFor(body)), this.ui.SENT,
      report => void this.router.navigate(['/finanzas/gastos/rendiciones', report.id]));
  }
}
