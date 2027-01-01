import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { CONTRATO_UI } from '@core/constants';
import { LineaContrato, LineaContratoRequest, OpcionUnidad, UnidadSeleccion } from '@core/models';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { optionBody } from '@core/utils/unidad-opcion';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';

export type ContratoLineaForm = FormGroup<{
  productoId: FormControl<number | null>;
  unidadId: FormControl<number | null>;
  presentacionId: FormControl<number | null>;
  precio: FormControl<number | null>;
  cantidadMaxima: FormControl<number | null>;
}>;

export const contratoLinea = (line?: LineaContrato): ContratoLineaForm => new FormGroup({
  productoId: new FormControl<number | null>(line?.productoId ?? null, Validators.required),
  unidadId: new FormControl<number | null>(line?.unidadId ?? null),
  presentacionId: new FormControl<number | null>(line?.presentacionId ?? null),
  precio: new FormControl<number | null>(line?.precio ?? null, Validators.required),
  cantidadMaxima: new FormControl<number | null>(line?.cantidadMaxima ?? null),
});

export const contratoLineasBody = (lines: FormArray<ContratoLineaForm>): LineaContratoRequest[] =>
  lines.getRawValue().map(l => ({
    productoId: l.productoId!, ...optionBody(l), precio: l.precio!,
    ...(l.cantidadMaxima === null ? {} : { cantidadMaxima: l.cantidadMaxima }),
  }));

@Component({
  selector: 'app-contrato-lineas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, InputNumberModule, FormFieldComponent, ProductoPickerComponent, UnidadPickerComponent],
  template: `
    @for (line of lines().controls; track line; let i = $index) {
      <div class="line" [formGroup]="line">
        <app-form-field [label]="ui.PRODUCT" [for]="prefix() + '-prod-' + i" [control]="line.controls.productoId"
          [error]="errors().of('lineas.' + i + '.productoId')" [messages]="{ required: ui.REQUIRED }">
          <app-producto-picker formControlName="productoId" [inputId]="prefix() + '-prod-' + i" />
        </app-form-field>
        <div class="form-field">
          <label [for]="prefix() + '-uni-' + i">{{ ui.UNIT }}</label>
          <app-unidad-picker [inputId]="prefix() + '-uni-' + i" [productoId]="line.controls.productoId.value" uso="compra"
            [initial]="initial(line)" (selectionChange)="onUnit(line, $event)" />
        </div>
        <app-form-field [label]="ui.PRICE" [for]="prefix() + '-precio-' + i" [control]="line.controls.precio"
          [error]="errors().of('lineas.' + i + '.precio')" [messages]="{ required: ui.REQUIRED }">
          <p-inputNumber [inputId]="prefix() + '-precio-' + i" formControlName="precio" mode="currency" currency="USD" locale="en-US"
            [min]="0" [maxFractionDigits]="6" />
        </app-form-field>
        <app-form-field [label]="ui.MAX" [for]="prefix() + '-max-' + i" [error]="errors().of('lineas.' + i + '.cantidadMaxima')">
          <p-inputNumber [inputId]="prefix() + '-max-' + i" formControlName="cantidadMaxima" [min]="0" [maxFractionDigits]="6" />
        </app-form-field>
        <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true" [ariaLabel]="ui.REMOVE_LINE(i + 1)"
          (onClick)="lines().removeAt(i)" />
      </div>
    }
    <p-button type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="add()" />
  `,
  styles: `
    .line { display: grid; gap: 0.75rem; grid-template-columns: minmax(12rem, 2fr) repeat(3, minmax(8rem, 1fr)) auto; align-items: start; }
    @media (max-width: 56rem) { .line { grid-template-columns: 1fr; } }
  `,
})
export class ContratoLineasComponent {
  readonly ui = CONTRATO_UI;
  readonly lines = input.required<FormArray<ContratoLineaForm>>();
  readonly errors = input.required<ServerFieldErrors>();
  readonly prefix = input('ct');

  initial(line: ContratoLineaForm): OpcionUnidad | null {
    const { unidadId, presentacionId } = line.getRawValue();
    return presentacionId !== null ? { presentacionId } : unidadId !== null ? { unidadId } : null;
  }

  onUnit(line: ContratoLineaForm, selection: UnidadSeleccion | null): void {
    line.controls.unidadId.setValue(selection?.unidadId ?? null);
    line.controls.presentacionId.setValue(selection?.presentacionId ?? null);
  }

  add(): void {
    this.lines().push(contratoLinea());
  }
}
