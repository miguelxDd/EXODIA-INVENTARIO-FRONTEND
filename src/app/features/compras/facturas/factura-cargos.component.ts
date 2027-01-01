import { formatCurrency } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { map, startWith, switchMap } from 'rxjs';
import { COMPRAS_UI, FACTURA_UI } from '@core/constants';
import { CargoTercero } from '@core/models';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

export type ChargeForm = FormGroup<{
  cargoId: FormControl<number | null>;
  importe: FormControl<number | null>;
  estimado: FormControl<number | null>;
}>;

export function chargeForm(charges: () => readonly CargoTercero[], cargoId: number | null): ChargeForm {
  const withinPending: ValidatorFn = control => {
    const chosen = control.parent?.get('cargoId')?.value;
    const charge = charges().find(c => c.cargoId === chosen);
    return charge && control.value > charge.pendiente ? { exceeds: true } : null;
  };
  const form: ChargeForm = new FormGroup({
    cargoId: new FormControl<number | null>(cargoId, Validators.required),
    importe: new FormControl<number | null>(null, [Validators.required, Validators.min(0.01)]),
    estimado: new FormControl<number | null>(null, [Validators.min(0), withinPending]),
  });
  // The limit belongs to the chosen charge.
  form.controls.cargoId.valueChanges.subscribe(() => form.controls.estimado.updateValueAndValidity());
  return form;
}

/** Lines of an expense invoice: which estimated charges of the order it settles. */
@Component({
  selector: 'app-factura-cargos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputNumberModule, MessageModule, ProgressSpinnerModule, SelectModule,
    FormFieldComponent],
  template: `
    <h2>{{ ui.LINES }}</h2>
    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" /></div>
    } @else if (loadError()) {
      <div class="row" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" (onClick)="retry.emit()" />
      </div>
    } @else if (!charges().length) {
      <p class="empty-msg">{{ ui.EMPTY }}</p>
    } @else {
      @for (line of lines().controls; track line; let i = $index) {
        <div class="line" [formGroup]="line">
          <app-form-field [label]="ui.CHARGE" [for]="'fp-cargo-' + i" [control]="line.controls.cargoId"
            [messages]="{ required: ui.CHARGE_REQUIRED }" [error]="lines().length === 1 ? chargeError() : null">
            <p-select [inputId]="'fp-cargo-' + i" formControlName="cargoId" [options]="options()[i]" optionLabel="label"
              optionValue="value" optionDisabled="taken" [placeholder]="ui.CHARGE_PLACEHOLDER" appendTo="body" fluid />
          </app-form-field>
          <app-form-field [label]="ui.AMOUNT" [for]="'fp-importe-' + i" [control]="line.controls.importe"
            [messages]="{ required: ui.AMOUNT_REQUIRED, min: ui.AMOUNT_REQUIRED }">
            <p-inputNumber [inputId]="'fp-importe-' + i" formControlName="importe" mode="currency" currency="USD"
              locale="en-US" [min]="0" fluid />
          </app-form-field>
          <app-form-field [label]="ui.ESTIMATE" [for]="'fp-estimado-' + i" [control]="line.controls.estimado"
            [hint]="ui.ESTIMATE_HINT" [messages]="{ exceeds: ui.ESTIMATE_EXCEEDS }"
            [error]="lines().length === 1 ? estimateError() : null">
            <p-inputNumber [inputId]="'fp-estimado-' + i" formControlName="estimado" mode="currency" currency="USD"
              locale="en-US" [min]="0" fluid />
          </app-form-field>
          @if (lines().length > 1) {
            <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE(i + 1)"
              (onClick)="remove.emit(i)" />
          }
        </div>
      }
      @if (lines().length > 1 && (chargeError() ?? estimateError()); as message) {
        <small class="field-error" role="alert">{{ message }}</small>
      }
      @if (lines().length < charges().length) {
        <div><p-button type="button" [label]="ui.ADD" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="add.emit()" /></div>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.75rem; }
    h2 { margin: 0; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .line {
      display: grid; gap: 0.75rem; align-items: start; padding: 0.75rem;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
    }
    .empty-msg { margin: 0; padding: 1rem; text-align: center; color: var(--p-text-muted-color); }
  `,
})
export class FacturaCargosComponent {
  readonly lines = input.required<FormArray<ChargeForm>>();
  readonly charges = input.required<readonly CargoTercero[]>();
  readonly loading = input(false);
  readonly loadError = input<string | null>(null);
  readonly chargeError = input<string | null>(null);
  readonly estimateError = input<string | null>(null);
  readonly retry = output<void>();
  readonly add = output<void>();
  readonly remove = output<number>();

  readonly ui = FACTURA_UI.EXPENSE;
  readonly retryLabel = COMPRAS_UI.COMMON.RETRY;

  private readonly values = toSignal(toObservable(this.lines).pipe(
    switchMap(lines => lines.valueChanges.pipe(startWith(null), map(() => lines.getRawValue())))), { initialValue: [] });

  /** For each line, the charges it may choose: those of the other lines are disabled. */
  readonly options = computed(() => {
    const chosen = this.values().map(v => v.cargoId);
    return chosen.map((own, row) => this.charges().map(c => ({
      value: c.cargoId,
      label: this.ui.OPTION(COMPRAS_UI.CHARGES.TYPES[c.tipo], c.descripcion, formatCurrency(c.pendiente, 'en-US', '$', 'USD', '1.2-2')),
      taken: c.cargoId !== own && chosen.some((other, i) => i !== row && other === c.cargoId),
    })));
  });
}
