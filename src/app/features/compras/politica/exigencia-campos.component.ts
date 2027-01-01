import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { COMPRAS_UI, POLITICA_UI } from '@core/constants';
import { ModoExigencia, RiesgoProveedor } from '@core/models';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

export type ExigenciaForm = FormGroup<{
  modo: FormControl<ModoExigencia>;
  montoDesde: FormControl<number | null>;
  categorias: FormControl<number[]>;
  departamentos: FormControl<string[]>;
  riesgos: FormControl<RiesgoProveedor[]>;
}>;

export interface CategoriasDisponibles {
  readonly estado: 'loading' | 'ready' | 'error' | 'forbidden';
  readonly opciones: readonly { value: number; label: string }[];
}

const MODES = (['NUNCA', 'SEGUN_REGLAS', 'SIEMPRE'] as const).map(value => ({ value, label: POLITICA_UI.MODES[value] }));
const RISKS = (['BAJO', 'MEDIO', 'ALTO'] as const).map(value => ({ value, label: POLITICA_UI.RISK_LABELS[value] }));

/** One «never / by rules / always» requirement of the purchasing policy. */
@Component({
  selector: 'app-exigencia-campos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, AutoCompleteModule, ButtonModule, InputNumberModule, MultiSelectModule, SelectModule, FormFieldComponent,
  ],
  template: `
    <div class="form-grid form-grid--2" [formGroup]="group()">
      <app-form-field [label]="ui.MODE" [for]="key() + '-modo'" [error]="errors().of(key() + '.modo')">
        <p-select [inputId]="key() + '-modo'" formControlName="modo" [options]="modes" optionLabel="label" optionValue="value" appendTo="body" />
      </app-form-field>
      @if (mode() === 'SEGUN_REGLAS') {
        <app-form-field [label]="ui.AMOUNT_FROM" [for]="key() + '-monto'" [error]="errors().of(key() + '.montoDesde')" [hint]="ui.RULES_HELP">
          <p-inputNumber [inputId]="key() + '-monto'" formControlName="montoDesde" mode="currency" currency="USD" locale="en-US" [min]="0" />
        </app-form-field>
        <app-form-field class="span-full" [label]="ui.CATEGORIES" [for]="key() + '-categorias'" [error]="errors().of(key() + '.categorias')">
          @if (categories().estado === 'forbidden') {
            <small class="field-error">{{ ui.CATEGORIES_FORBIDDEN }}</small>
          } @else if (categories().estado === 'error') {
            <small class="field-error" role="alert">{{ ui.CATEGORIES_ERROR }}</small>
          } @else {
            <p-multiselect [inputId]="key() + '-categorias'" formControlName="categorias" [options]="$any(categories().opciones)"
              optionLabel="label" optionValue="value" [filter]="true" filterBy="label" display="chip"
              [loading]="categories().estado === 'loading'" [placeholder]="ui.CATEGORIES_PLACEHOLDER" appendTo="body" />
          }
        </app-form-field>
        @if (departments()) {
          <app-form-field class="span-full" [label]="ui.DEPARTMENTS" [for]="key() + '-departamentos'" [hint]="ui.DEPARTMENTS_HINT"
            [error]="errors().of(key() + '.departamentos')">
            <p-autocomplete [inputId]="key() + '-departamentos'" formControlName="departamentos" [multiple]="true" [typeahead]="false"
              [addOnBlur]="true" />
          </app-form-field>
        }
        @if (risks()) {
          <app-form-field class="span-full" [label]="ui.RISKS" [for]="key() + '-riesgos'" [error]="errors().of(key() + '.riesgos')">
            <p-multiselect [inputId]="key() + '-riesgos'" formControlName="riesgos" [options]="riskOptions" optionLabel="label"
              optionValue="value" display="chip" [placeholder]="ui.RISKS_PLACEHOLDER" appendTo="body" />
          </app-form-field>
        }
      }
    </div>
  `,
})
export class ExigenciaCamposComponent {
  readonly ui = POLITICA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly modes = MODES;
  readonly riskOptions = RISKS;

  readonly group = input.required<ExigenciaForm>();
  readonly key = input.required<string>();
  readonly mode = input.required<ModoExigencia>();
  readonly categories = input.required<CategoriasDisponibles>();
  readonly errors = input.required<ServerFieldErrors>();
  readonly departments = input(false);
  readonly risks = input(false);
}
