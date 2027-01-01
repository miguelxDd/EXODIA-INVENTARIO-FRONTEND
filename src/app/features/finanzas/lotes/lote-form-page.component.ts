import { ChangeDetectionStrategy, Component, computed, Injector, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { map, tap } from 'rxjs';
import { LOTES_UI } from '@core/constants';
import { CuentaPorPagarService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { toIsoDay } from '@core/utils/iso-day';
import { resourceError } from '@core/utils/money-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { notBlank } from '@shared/forms/form-validators';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-lote-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule, MessageModule,
    TableModule, FormFieldComponent, LoadErrorComponent, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div><h1>{{ ui.NEW }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/lotes-pago" />
    </div>
    @if (command.error() || localError()) { <p-message severity="error" role="alert" [text]="localError() || command.error()" /> }
    @if (error()) { <app-load-error [message]="error()" (retry)="documents.reload()" /> }
    <form class="form surface-panel" [formGroup]="form" (ngSubmit)="save()">
      <div class="form-grid">
        <app-form-field [label]="ui.DESCRIPTION" for="lote-descripcion" [control]="form.controls.descripcion" [error]="command.of('descripcion')">
          <input pInputText id="lote-descripcion" formControlName="descripcion" maxlength="250" />
        </app-form-field>
        <app-form-field [label]="ui.PLANNED" for="lote-fecha" [control]="form.controls.fechaPrevista" [error]="command.of('fechaPrevista')">
          <p-datepicker appFechaInicial inputId="lote-fecha" formControlName="fechaPrevista" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
        </app-form-field>
      </div>
      <section class="surface-panel" aria-labelledby="lote-documentos">
        <h2 id="lote-documentos">{{ ui.DOCUMENTS }}</h2>
        <p-table [value]="rows()" [loading]="documents.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.SUPPLIER }}</th><th>{{ ui.DOCUMENT }}</th><th>{{ ui.PLANNED }}</th><th class="num">{{ ui.BALANCE }}</th>
              <th class="num">{{ ui.AMOUNT }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.proveedorCodigo }} · {{ row.proveedorNombre }}</td>
              <td>{{ row.referencia }}<span class="muted">{{ row.numeroDocumento }}</span></td>
              <td>{{ row.vencimiento | isoDay }}</td>
              <td class="num">{{ row.saldo | usd }}</td>
              <td>
                @if (amounts.controls[row.id]; as control) {
                  <div class="cell-actions">
                    <p-inputnumber [formControl]="control" mode="currency" currency="USD" locale="en-US" [min]="0" [max]="row.saldo"
                      [ariaLabel]="ui.AMOUNT_LABEL(row.referencia)" />
                    <p-button type="button" icon="pi pi-check" severity="secondary" [text]="true"
                      [ariaLabel]="ui.AMOUNT_LABEL(row.referencia)" (onClick)="control.setValue(row.saldo)" />
                  </div>
                  @if (lineError(row.id); as message) { <small class="field-error" role="alert">{{ message }}</small> }
                }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.NO_DOCUMENTS }}</td></tr></ng-template>
        </p-table>
        <p class="num" aria-live="polite">{{ ui.TOTAL }}: <strong>{{ total() | usd }}</strong></p>
      </section>
      <div class="form-actions"><p-button type="submit" [label]="ui.SAVE" [loading]="command.busy()" /></div>
    </form>
  `,
})
export class LoteFormPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly router = inject(Router);
  private readonly submission = new IdempotentSubmission();
  private readonly injector = inject(Injector);

  readonly ui = LOTES_UI;
    readonly localError = signal('');
  // Server paths point at the position in the list that was sent.
  private sentLines: number[] = [];
  readonly form = new FormGroup({
    descripcion: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    fechaPrevista: new FormControl<Date | null>(businessNow(), Validators.required),
  });
  readonly command = injectCommand(['descripcion', 'fechaPrevista', 'detalle.*.importe'], this.form);
  readonly amounts = new FormRecord<FormControl<number | null>>({});
  private readonly amountsValue = toSignal(this.amounts.valueChanges);

  readonly documents = rxResource({
    stream: () => this.api.listar({ conSaldo: true }, 0, 100).pipe(
      map(page => page.contenido.filter(d => d.estado === 'PENDIENTE' || d.estado === 'PARCIAL')),
      tap(rows => rows.forEach(row => this.amounts.addControl(String(row.id), new FormControl<number | null>(null)))),
    ),
  });
  readonly rows = computed(() => this.documents.hasValue() ? this.documents.value() : []);
  readonly error = computed(() => resourceError(this.documents, this.ui.LOAD_ERROR));
  readonly total = computed(() => {
    this.amountsValue();
    return Object.values(this.amounts.getRawValue()).reduce<number>((sum, v) => sum + Math.round((v ?? 0) * 100), 0) / 100;
  });

  constructor() {
    this.amounts.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.command.clear());
  }

  save(): void {
    this.localError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const detalle = Object.entries(this.amounts.getRawValue()).filter(([, v]) => (v ?? 0) > 0)
      .map(([id, v]) => ({ documentoId: Number(id), importe: v! }));
    if (!detalle.length) {
      this.localError.set(this.ui.NOTHING);
      return;
    }
    const value = this.form.getRawValue();
    const body = { descripcion: value.descripcion.trim(), fechaPrevista: toIsoDay(value.fechaPrevista!), detalle };
    this.sentLines = detalle.map(line => line.documentoId);
    this.command.run(this.api.crearLote(body, this.submission.keyFor(body)), this.ui.SAVE,
      lot => void this.router.navigate(['/finanzas/lotes-pago', lot.id]));
  }

  lineError(documentId: number): string | null {
    const index = this.sentLines.indexOf(documentId);
    return index < 0 ? null : this.command.of(`detalle.${index}.importe`);
  }
}
