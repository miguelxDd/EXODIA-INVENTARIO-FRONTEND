import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { COMPRAS_UI, CONFORMIDAD_UI } from '@core/constants';
import { Conformidad, ConformidadRequest, LineaOrdenCompra, OrdenCompra } from '@core/models';
import { ConformidadService } from '@core/services';
import { businessNow, dayEnd } from '@core/utils/business-date';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { quantityText } from '@core/utils/unidad-opcion';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { UiError, isService, serverDetail, toIsoDate } from '../ordenes/orden-utils';

type LineForm = FormGroup<{ cantidad: FormControl<number | null> }>;

@Component({
  selector: 'app-conformidad-registrar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule, MessageModule,
    TextareaModule, FormFieldComponent, FechaInicialDirective,
  ],
  template: `
    <p-dialog [header]="ui.REGISTER_HEADING(order().numero)" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" class="form" novalidate>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <div class="form-grid form-grid--2">
          <app-form-field [label]="ui.DATE" for="cnf-fecha" [control]="form.controls.fecha" [error]="errors.of('fecha')"
            [messages]="{ required: ui.DATE_REQUIRED }">
            <p-datepicker appFechaInicial inputId="cnf-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true"
              [maxDate]="today" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.MILESTONE" for="cnf-hito" [error]="errors.of('hito')">
            <input pInputText id="cnf-hito" formControlName="hito" maxlength="200" />
          </app-form-field>
        </div>
        <fieldset formArrayName="lineas">
          <legend>{{ ui.LINES }}</legend>
          @for (row of rows; track row.line.id; let i = $index) {
            <div [formGroupName]="i">
              <app-form-field [label]="row.label" [for]="'cnf-cant-' + i" [hint]="row.hint"
                [error]="errors.of('lineas.' + i + '.cantidad') ?? errors.of('lineas.' + i + '.lineaOrdenId') ?? overError(i)">
                <p-inputNumber [inputId]="'cnf-cant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="6" [useGrouping]="false" />
              </app-form-field>
            </div>
          }
        </fieldset>
        <app-form-field [label]="ui.NOTES" for="cnf-notas" [error]="errors.of('observaciones')">
          <textarea pTextarea id="cnf-notas" formControlName="observaciones" rows="2" maxlength="500"></textarea>
        </app-form-field>
        <app-form-field [label]="ui.EVIDENCE" for="cnf-evidencia" [hint]="ui.EVIDENCE_HINT" [error]="errors.of('evidencia')">
          <input pInputText id="cnf-evidencia" formControlName="evidencia" maxlength="500" />
        </app-form-field>
        <button type="submit" class="sr-only">{{ ui.REGISTER }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.REGISTER" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.75rem; }
    legend { font-weight: 600; margin-bottom: 0.5rem; }
  `,
})
export class ConformidadRegistrarDialogComponent {
  private readonly api = inject(ConformidadService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = CONFORMIDAD_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly order = input.required<OrdenCompra>();
  readonly registered = output<Conformidad>();

  readonly today = dayEnd(businessNow());
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    fecha: new FormControl<Date | null>(businessNow(), Validators.required),
    hito: new FormControl('', { nonNullable: true }),
    observaciones: new FormControl('', { nonNullable: true }),
    evidencia: new FormControl('', { nonNullable: true }),
    lineas: new FormArray<LineForm>([]),
  });
  readonly errors = serverFieldErrors([this.form]);
  rows: { line: LineaOrdenCompra; label: string; hint: string }[] = [];

  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';
  private submitted = false;

  ngOnInit(): void {
    this.rows = this.order().lineas.filter(l => isService(l) && l.saldo > 0).map(line => ({
      line,
      label: line.descripcion ?? '',
      hint: this.ui.PENDING(quantityText(line.saldo, line.unidadNombre)),
    }));
    for (const _ of this.rows) this.form.controls.lineas.push(new FormGroup({ cantidad: new FormControl<number | null>(null) }));
  }

  overError(index: number): string | null {
    const value = this.form.controls.lineas.at(index).controls.cantidad.value;
    return this.submitted && value !== null && value > this.rows[index].line.saldo ? this.ui.OVER : null;
  }

  save(): void {
    if (this.saving()) return;
    this.submitted = true;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    // Only the rows with a quantity travel; the server numbers its errors over those.
    const sent = v.lineas.flatMap((l, row) => l.cantidad ? [{ row, cantidad: l.cantidad }] : []);
    if (!sent.length) {
      this.error.set(this.ui.NO_QUANTITY);
      return;
    }
    if (sent.some(s => s.cantidad > this.rows[s.row].line.saldo)) return;
    const request: ConformidadRequest = {
      ordenId: this.order().id,
      fecha: toIsoDate(v.fecha!),
      ...(v.hito.trim() ? { hito: v.hito.trim() } : {}),
      ...(v.observaciones.trim() ? { observaciones: v.observaciones.trim() } : {}),
      ...(v.evidencia.trim() ? { evidencia: v.evidencia.trim() } : {}),
      lineas: sent.map(s => ({ lineaOrdenId: this.rows[s.row].line.id, cantidad: s.cantidad })),
    };
    const serialized = JSON.stringify(request);
    if (serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.saving.set(true);
    this.api.registrar(request, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: act => {
        this.saving.set(false);
        this.visible.set(false);
        this.registered.emit(act);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err, { lineas: sent.map(s => s.row) })) {
          this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
        }
      },
    });
  }
}
