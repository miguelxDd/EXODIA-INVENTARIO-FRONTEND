import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { COMPRAS_UI, REVISION_UI } from '@core/constants';
import { LineaOrdenCompra, OrdenCompra, RevisionOrdenRequest } from '@core/models';
import { RevisionOrdenService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, fromIsoDate, serverDetail, toIsoDate } from './orden-utils';

type LineForm = FormGroup<{
  cantidadPendiente: FormControl<number | null>; precioUnitario: FormControl<number | null>; descuento: FormControl<number | null>;
}>;

@Component({
  selector: 'app-orden-revisar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, MessageModule, TextareaModule,
    FormFieldComponent, ProductoLabelComponent],
  template: `
    <p-dialog [header]="ui.HEADING(order().numero)" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" class="form" novalidate>
        <p class="muted">{{ ui.HELP }}</p>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <app-form-field [label]="ui.REASON" for="rv-motivo" [control]="form.controls.motivo" [error]="errors.of('motivo')"
          [messages]="{ required: ui.REASON_REQUIRED }">
          <textarea pTextarea id="rv-motivo" formControlName="motivo" rows="2" maxlength="500"></textarea>
        </app-form-field>
        <app-form-field [label]="ui.DELIVERY" for="rv-fecha" [error]="errors.of('fechaEntregaEsperada')">
          <p-datepicker inputId="rv-fecha" formControlName="fechaEntregaEsperada" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
        </app-form-field>
        <div formArrayName="lineas">
          @for (line of lines; track line.id; let i = $index) {
            <fieldset [formGroupName]="i">
              <legend>
                @if (line.productoId !== null) { <app-producto-label [id]="line.productoId" /> }
                @else { {{ line.descripcion }} }
                <small class="muted">{{ ui.PENDING }}: {{ line.saldo }} {{ line.unidadNombre }}</small>
              </legend>
              <div class="fields">
                <app-form-field [label]="ui.NEW_PENDING" [for]="'rv-cant-' + line.id"
                  [error]="errors.of('lineas.' + i + '.cantidadPendiente') ?? errors.of('lineas.' + i + '.lineaOrdenId')">
                  <p-inputNumber [inputId]="'rv-cant-' + line.id" formControlName="cantidadPendiente" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
                <app-form-field [label]="ui.PRICE" [for]="'rv-precio-' + line.id" [error]="errors.of('lineas.' + i + '.precioUnitario')">
                  <p-inputNumber [inputId]="'rv-precio-' + line.id" formControlName="precioUnitario" mode="currency" currency="USD"
                    locale="en-US" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
                <app-form-field [label]="ui.DISCOUNT" [for]="'rv-desc-' + line.id" [error]="errors.of('lineas.' + i + '.descuento')">
                  <p-inputNumber [inputId]="'rv-desc-' + line.id" formControlName="descuento" mode="currency" currency="USD" locale="en-US"
                    [min]="0" />
                </app-form-field>
              </div>
            </fieldset>
          }
        </div>
        <button type="submit" class="sr-only">{{ ui.SEND }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.SEND" icon="pi pi-send" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    fieldset { border: 0; border-top: 1px solid var(--p-content-border-color); margin: 0; padding: 0.75rem 0; }
    legend { font-weight: 600; display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .fields { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class OrdenRevisarDialogComponent implements OnInit {
  private readonly api = inject(RevisionOrdenService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = REVISION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly order = input.required<OrdenCompra>();
  readonly proposed = output<void>();
  /** The order changed under the proposal. */
  readonly stale = output<string>();

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    fechaEntregaEsperada: new FormControl<Date | null>(null),
    lineas: new FormArray<LineForm>([]),
  });
  readonly errors = serverFieldErrors([this.form]);
  lines: LineaOrdenCompra[] = [];

  ngOnInit(): void {
    const order = this.order();
    this.lines = order.lineas.filter(l => l.saldo > 0);
    this.form.controls.fechaEntregaEsperada.setValue(order.fechaEntregaEsperada ? fromIsoDate(order.fechaEntregaEsperada) : null);
    for (const line of this.lines) {
      this.form.controls.lineas.push(new FormGroup({
        cantidadPendiente: new FormControl<number | null>(line.saldo, [Validators.required, Validators.min(0)]),
        precioUnitario: new FormControl<number | null>(line.precioUnitario),
        descuento: new FormControl<number | null>(line.descuento ?? 0),
      }));
    }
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
    const { request, rows } = this.request();
    if (!request) {
      this.error.set(this.ui.NOTHING);
      return;
    }
    this.saving.set(true);
    this.api.proponer(this.order().id, request, this.submission.keyFor(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible.set(false);
        this.proposed.emit();
      },
      error: (err: UiError) => {
        this.saving.set(false);
        const message = serverDetail(err) || this.ui.SAVE_ERROR;
        if (err.status === 409) {
          this.visible.set(false);
          this.stale.emit(message);
        } else if (!this.errors.show(err, { lineas: rows })) {
          this.error.set(message);
        }
      },
    });
  }

  /** Only the lines the user changed travel. */
  request(): { request: RevisionOrdenRequest | null; rows: number[] } {
    const order = this.order();
    const v = this.form.getRawValue();
    const rows: number[] = [];
    const lineas = v.lineas.flatMap((l, row) => {
      const line = this.lines[row];
      const price = l.precioUnitario ?? line.precioUnitario;
      const discount = l.descuento ?? 0;
      const priceChanged = price !== line.precioUnitario;
      const discountChanged = discount !== (line.descuento ?? 0);
      if (l.cantidadPendiente === line.saldo && !priceChanged && !discountChanged) return [];
      rows.push(row);
      return [{
        lineaOrdenId: line.id, cantidadPendiente: l.cantidadPendiente!,
        ...(priceChanged ? { precioUnitario: price } : {}), ...(discountChanged ? { descuento: discount } : {}),
      }];
    });
    const date = v.fechaEntregaEsperada ? toIsoDate(v.fechaEntregaEsperada) : null;
    const dateChanged = date !== null && date !== order.fechaEntregaEsperada;
    if (!lineas.length && !dateChanged) return { request: null, rows };
    return {
      request: {
        version: order.version, motivo: v.motivo.trim(), ...(dateChanged ? { fechaEntregaEsperada: date! } : {}), lineas,
      },
      rows,
    };
  }
}
