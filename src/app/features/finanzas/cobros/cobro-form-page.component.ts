import { ChangeDetectionStrategy, Component, Injector, computed, effect, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { tap } from 'rxjs';
import { COBRAR_UI, COBROS_UI, PAGOS_UI } from '@core/constants';
import { CobroRequest, DocumentoCobrarResumen, FormaPago } from '@core/models';
import { CuentaPorCobrarService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { toIsoDay } from '@core/utils/iso-day';
import { resourceError } from '@core/utils/money-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { businessNow, dayEnd } from '@core/utils/business-date';

type Origin = 'cuenta' | 'caja' | 'ninguno';

const cents = (value: number | null | undefined): number => Math.round((value ?? 0) * 100);

@Component({
  selector: 'app-cobro-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [FundsLookup],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule, MessageModule,
    SelectModule, TableModule, FormFieldComponent, LoadErrorComponent, TerceroPickerComponent, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div><h1>{{ ui.NEW }}</h1></div>
      <p-button [label]="back" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/cobros" />
    </div>
    @if (command.error()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    @if (funds.error()) { <p-message severity="warn" role="status" [text]="funds.error()" /> }

    <form class="form surface-panel" [formGroup]="form" (ngSubmit)="save()">
      <div class="form-grid">
        <app-form-field class="span-full" [label]="ui.CLIENT" for="cobro-cliente" [control]="form.controls.clienteId" [error]="command.of('clienteId')">
          <app-tercero-picker inputId="cobro-cliente" formControlName="clienteId" partyRole="CLIENTE" />
        </app-form-field>
        <app-form-field [label]="ui.DATE" for="cobro-fecha" [control]="form.controls.fecha" [error]="command.of('fecha')">
          <p-datepicker appFechaInicial inputId="cobro-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" [maxDate]="today"
            appendTo="body" />
        </app-form-field>
        <app-form-field [label]="ui.METHOD" for="cobro-forma" [control]="form.controls.formaPago" [error]="command.of('formaPago')">
          <p-select inputId="cobro-forma" formControlName="formaPago" [options]="methods" optionLabel="label" optionValue="value"
            appendTo="body" />
        </app-form-field>
        <app-form-field [label]="ui.ORIGIN" for="cobro-origen" [control]="form.controls.origen">
          <p-select inputId="cobro-origen" formControlName="origen" [options]="$any(ui.ORIGINS)" optionLabel="label" optionValue="value"
            appendTo="body" />
        </app-form-field>
        @if (origin() === 'cuenta') {
          <app-form-field [label]="ui.ACCOUNT" for="cobro-cuenta" [control]="form.controls.cuentaFinancieraId" [error]="command.of('cuentaFinancieraId')">
            <p-select inputId="cobro-cuenta" formControlName="cuentaFinancieraId" [options]="funds.accountOptions()" optionLabel="label"
              optionValue="value" [filter]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
        } @else if (origin() === 'caja') {
          <app-form-field [label]="ui.REGISTER" for="cobro-caja" [control]="form.controls.puntoVentaId" [error]="command.of('puntoVentaId')">
            <p-select inputId="cobro-caja" formControlName="puntoVentaId" [options]="$any(funds.registers())" optionLabel="label"
              optionValue="value" [filter]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
        }
        <app-form-field [label]="ui.REFERENCE" for="cobro-referencia" [control]="form.controls.referenciaBancaria" [error]="command.of('referenciaBancaria')">
          <input pInputText id="cobro-referencia" formControlName="referenciaBancaria" maxlength="80" />
        </app-form-field>
        <app-form-field [label]="ui.IMPORT" for="cobro-importe" [control]="form.controls.importe" [error]="localError() || command.of('importe')" [hint]="ui.IMPORT_HINT">
          <p-inputnumber inputId="cobro-importe" formControlName="importe" mode="currency" currency="USD" locale="en-US" [min]="0.01" />
        </app-form-field>
        <app-form-field [label]="ui.COMMENT" for="cobro-comentario" [control]="form.controls.comentario" [error]="command.of('comentario')">
          <input pInputText id="cobro-comentario" formControlName="comentario" maxlength="500" />
        </app-form-field>
      </div>

      @if (documentsError()) {
        <app-load-error [message]="documentsError()" (retry)="documents.reload()" />
      } @else if (documents.isLoading() || documents.hasValue()) {
        <section class="surface-panel" aria-labelledby="cobro-documentos">
          <h2 id="cobro-documentos">{{ ui.DOCUMENTS }}</h2>
          <p class="muted">{{ ui.SEPARATE_HINT }}</p>
          <p-table [value]="rows()" [loading]="documents.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr>
                <th>{{ ui.DOCUMENT }}</th><th>{{ due }}</th><th class="num">{{ balance }}</th><th class="num">{{ ui.TO_APPLY }}</th>
              </tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>{{ row.referencia }}<span class="muted">{{ row.numeroDocumento }}</span></td>
                <td>{{ row.vencimiento | isoDay }}</td>
                <td class="num">{{ row.saldo | usd }}</td>
                <td>
                  @if (amounts.controls[row.id]; as control) {
                    <div class="cell-actions">
                      <p-inputnumber [formControl]="control" mode="currency" currency="USD" locale="en-US" [min]="0" [max]="row.saldo"
                        [ariaLabel]="ui.TO_APPLY_LABEL(row.referencia)" />
                      <p-button type="button" icon="pi pi-check" severity="secondary" [text]="true"
                        [ariaLabel]="ui.APPLY_ALL(row.referencia)" (onClick)="control.setValue(row.saldo)" />
                    </div>
                    @if (lineError(row.id); as message) { <small class="field-error" role="alert">{{ message }}</small> }
                  }
                </td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.NO_DOCUMENTS }}</td></tr></ng-template>
          </p-table>
          <p class="num" aria-live="polite">{{ ui.TOTAL_APPLIED }}: <strong>{{ applied() | usd }}</strong></p>
        </section>
      }
      <div class="form-actions">
        <p-button type="submit" [label]="ui.SAVE" [loading]="command.busy()" />
      </div>
    </form>
  `,
})
export class CobroFormPageComponent {
  private readonly api = inject(CuentaPorCobrarService);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = COBROS_UI;
  readonly back = COBRAR_UI.BACK;
  readonly due = COBRAR_UI.DUE;
  readonly balance = COBRAR_UI.BALANCE;
  readonly methods = PAGOS_UI.METHODS;
  readonly today = dayEnd(businessNow());
    readonly localError = signal('');
  // Server paths point at the position in the list that was sent.
  private sentLines: number[] = [];
  readonly form = new FormGroup({
    clienteId: new FormControl<number | null>(null, Validators.required),
    fecha: new FormControl<Date | null>(businessNow(), Validators.required),
    formaPago: new FormControl<FormaPago>('EFECTIVO', { nonNullable: true }),
    origen: new FormControl<Origin>('cuenta', { nonNullable: true }),
    cuentaFinancieraId: new FormControl<number | null>(null),
    puntoVentaId: new FormControl<number | null>(null),
    referenciaBancaria: new FormControl('', { nonNullable: true }),
    importe: new FormControl<number | null>(null),
    comentario: new FormControl('', { nonNullable: true }),
  });
  readonly command = injectCommand(['clienteId', 'fecha', 'formaPago', 'cuentaFinancieraId', 'puntoVentaId', 'referenciaBancaria', 'importe', 'comentario', 'aplicaciones.*.importe'], this.form);
  readonly amounts = new FormRecord<FormControl<number | null>>({});
  readonly origin = toSignal(this.form.controls.origen.valueChanges, { initialValue: this.form.controls.origen.value });
  private readonly clientId = toSignal(this.form.controls.clienteId.valueChanges, { initialValue: null });
  private readonly amountsValue = toSignal(this.amounts.valueChanges);

  readonly documents = rxResource({
    params: () => this.clientId() ?? undefined,
    stream: ({ params }) => this.api.listar({ clienteId: params, conSaldo: true }, 0, 100)
      .pipe(tap(page => this.buildAmounts(page.contenido))),
  });
  readonly rows = computed(() => this.documents.hasValue() ? this.documents.value().contenido : []);
  readonly documentsError = computed(() => resourceError(this.documents, COBRAR_UI.LOAD_ERROR));
  readonly applied = computed(() => {
    this.amountsValue();
    return Object.values(this.amounts.getRawValue()).reduce<number>((sum, v) => sum + cents(v), 0) / 100;
  });

  constructor() {
    this.amounts.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.command.clear());
    this.funds.loadAvailableAccounts();
    this.funds.loadRegisters();
    effect(() => {
      const registers = this.funds.registers();
      const control = this.form.controls.puntoVentaId;
      if (registers.length === 1 && control.value === null) control.setValue(registers[0].value);
    });
    this.form.controls.clienteId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.buildAmounts([]));
    const client = Number(this.params.get('clienteId'));
    if (client) queueMicrotask(() => this.form.controls.clienteId.setValue(client));
  }

  request(): CobroRequest {
    const value = this.form.getRawValue();
    return {
      clienteId: value.clienteId!,
      fecha: toIsoDay(value.fecha!),
      formaPago: value.formaPago,
      referenciaBancaria: value.referenciaBancaria.trim() || null,
      cuentaFinancieraId: value.origen === 'cuenta' ? value.cuentaFinancieraId : null,
      puntoVentaId: value.origen === 'caja' ? value.puntoVentaId : null,
      comentario: value.comentario.trim() || null,
      importe: value.importe,
      aplicaciones: Object.entries(this.amounts.getRawValue())
        .filter(([, amount]) => (amount ?? 0) > 0)
        .map(([id, amount]) => ({ documentoId: Number(id), importe: amount! })),
    };
  }

  save(): void {
    this.localError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const request = this.request();
    if (!request.aplicaciones.length && !request.importe) {
      this.localError.set(this.ui.NOTHING);
      focusFirstError(this.injector);
      return;
    }
    if (request.importe !== null && cents(request.importe) < cents(this.applied())) {
      this.localError.set(this.ui.LESS_THAN_APPLIED);
      focusFirstError(this.injector);
      return;
    }
    this.sentLines = (request.aplicaciones ?? []).map(line => line.documentoId);
    this.command.run(this.api.cobrar(request, this.submission.keyFor(request)), this.ui.SAVE,
      payment => void this.router.navigate(['/finanzas/cobros', payment.id]));
  }

  private buildAmounts(rows: readonly DocumentoCobrarResumen[]): void {
    for (const key of Object.keys(this.amounts.controls)) this.amounts.removeControl(key);
    const wanted = Number(this.params.get('documentoId'));
    for (const row of rows) {
      this.amounts.addControl(String(row.id), new FormControl<number | null>(row.id === wanted ? row.saldo : null));
    }
  }

  lineError(documentId: number): string | null {
    const index = this.sentLines.indexOf(documentId);
    return index < 0 ? null : this.command.of(`aplicaciones.${index}.importe`);
  }
}
