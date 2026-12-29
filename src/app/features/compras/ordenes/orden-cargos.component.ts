import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TooltipModule } from 'primeng/tooltip';
import { COMPRAS_UI } from '@core/constants';
import { BaseProrrateo, CargoOrden, TipoCargo } from '@core/models';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

export type CargoForm = FormGroup<{
  tipo: FormControl<TipoCargo>;
  monto: FormControl<number | null>;
  base: FormControl<BaseProrrateo>;
  capitalizable: FormControl<boolean>;
  delProveedor: FormControl<boolean>;
  gravado: FormControl<boolean>;
  descripcion: FormControl<string>;
}>;

export const newCharge = (cargo?: CargoOrden): CargoForm => new FormGroup({
  tipo: new FormControl<TipoCargo>(cargo?.tipo ?? 'FLETE', { nonNullable: true }),
  monto: new FormControl<number | null>(cargo?.monto ?? null, [Validators.required, Validators.min(0.01)]),
  base: new FormControl<BaseProrrateo>(cargo?.base ?? 'VALOR', { nonNullable: true }),
  capitalizable: new FormControl(cargo?.capitalizable ?? true, { nonNullable: true }),
  delProveedor: new FormControl(cargo?.delProveedor ?? true, { nonNullable: true }),
  gravado: new FormControl(cargo?.gravado ?? true, { nonNullable: true }),
  descripcion: new FormControl(cargo?.descripcion ?? '', { nonNullable: true, validators: Validators.maxLength(200) }),
});

export function toCharge(form: CargoForm): CargoOrden {
  const v = form.getRawValue();
  const discount = v.tipo === 'DESCUENTO';
  const supplier = discount || v.delProveedor;
  return {
    tipo: v.tipo, monto: v.monto!, base: v.base,
    capitalizable: discount || v.capitalizable,
    delProveedor: supplier,
    gravado: supplier && !discount && v.gravado,
    ...(v.descripcion.trim() ? { descripcion: v.descripcion.trim() } : {}),
  };
}

@Component({
  selector: 'app-orden-cargos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, SelectModule,
    TooltipModule, FormFieldComponent],
  template: `
    <div class="charges">
      @for (charge of charges().controls; track charge; let i = $index) {
        <div class="charge" [formGroup]="charge">
          <app-form-field [label]="ui.TYPE" [for]="'oc-cargo-tipo-' + i">
            <p-select [inputId]="'oc-cargo-tipo-' + i" formControlName="tipo" [options]="types" optionLabel="label"
              optionValue="value" appendTo="body" (onChange)="onType(charge, $event.value)" />
          </app-form-field>
          <app-form-field [label]="ui.AMOUNT" [for]="'oc-cargo-monto-' + i" [control]="charge.controls.monto"
            [messages]="{ required: ui.AMOUNT_POSITIVE, min: ui.AMOUNT_POSITIVE }">
            <p-inputNumber [inputId]="'oc-cargo-monto-' + i" formControlName="monto" [min]="0" mode="currency"
              currency="USD" locale="en-US" />
          </app-form-field>
          <app-form-field [label]="ui.BASIS" [for]="'oc-cargo-base-' + i">
            <p-select [inputId]="'oc-cargo-base-' + i" formControlName="base" [options]="bases" optionLabel="label"
              optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.DESCRIPTION" [for]="'oc-cargo-desc-' + i" [control]="charge.controls.descripcion">
            <input pInputText [id]="'oc-cargo-desc-' + i" formControlName="descripcion" maxlength="200" />
          </app-form-field>
          <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
            [pTooltip]="ui.REMOVE" [ariaLabel]="ui.REMOVE + ' ' + (i + 1)" (onClick)="charges().removeAt(i)" />
          @if (charge.controls.tipo.value !== 'DESCUENTO') {
            <div class="flags">
              <label><p-checkbox formControlName="delProveedor" [binary]="true" /> {{ ui.BY_SUPPLIER }}</label>
              <label><p-checkbox formControlName="capitalizable" [binary]="true" /> {{ ui.CAPITALIZABLE }}</label>
              @if (charge.controls.delProveedor.value) {
                <label><p-checkbox formControlName="gravado" [binary]="true" /> {{ ui.TAXED }}</label>
              } @else {
                <small class="muted">{{ ui.THIRD_PARTY_HINT }}</small>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .charges { display: flex; flex-direction: column; gap: 0.75rem; container-type: inline-size; }
    .charge {
      display: grid; gap: 0.75rem; align-items: start; padding: 0.75rem; grid-template-columns: 1fr;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
    }
    .flags { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 1rem; }
    .flags label { display: inline-flex; align-items: center; gap: 0.4rem; }
    .muted { color: var(--p-text-muted-color); }
    @container (min-width: 50rem) {
      .charge { grid-template-columns: minmax(10rem, 1fr) minmax(0, 1fr) minmax(10rem, 1fr) minmax(0, 1.6fr) auto; }
      .charge > p-button { margin-top: 1.5rem; }
    }
  `,
})
export class OrdenCargosComponent {
  readonly charges = input.required<FormArray<CargoForm>>();
  readonly ui = COMPRAS_UI.CHARGES;
  readonly types = Object.entries(COMPRAS_UI.CHARGES.TYPES).map(([value, label]) => ({ value, label }));
  readonly bases = Object.entries(COMPRAS_UI.CHARGES.BASES).map(([value, label]) => ({ value, label }));

  // Customs duties carry no VAT.
  onType(charge: CargoForm, type: TipoCargo): void { charge.controls.gravado.setValue(type !== 'ARANCEL'); }
}
