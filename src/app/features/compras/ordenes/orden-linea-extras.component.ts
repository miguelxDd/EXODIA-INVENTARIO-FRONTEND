import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { COMPRAS_UI, LINEA_UI } from '@core/constants';
import { TipoLineaOrden } from '@core/models';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { OrdenLineaCatalogos } from './orden-linea-catalogos';

export interface LineExtrasControls {
  descripcion: FormControl<string>;
  gravado: FormControl<boolean>;
  cuentaContable: FormControl<string | null>;
  categoriaActivo: FormControl<string | null>;
  centroCostoId: FormControl<number | null>;
}

/** The fields of a line that depend on its type, besides product, unit, quantity and price. */
@Component({
  selector: 'app-orden-linea-extras',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, InputTextModule, SelectModule, FormFieldComponent],
  template: `
    <div class="form-grid form-grid--3" [formGroup]="line()">
      @if (tipo() === 'ACTIVO_FIJO') {
        <app-form-field [label]="ui.CATEGORY" [for]="'oc-cat-' + index()"
          [control]="catalogs.categories().estado === 'forbidden' ? null : controls().categoriaActivo"
          [error]="errors().of('lineas.' + index() + '.categoriaActivo')" [messages]="{ required: ui.REQUIRED.CATEGORY }">
          @let categories = catalogs.categories();
          @if (categories.estado === 'forbidden') {
            <input pInputText [id]="'oc-cat-' + index()" [value]="controls().categoriaActivo.value ?? ''" readonly />
            <small class="field-error">{{ ui.CATEGORY_FORBIDDEN }}</small>
          } @else if (categories.estado === 'error') {
            <small class="field-error" role="alert">{{ ui.LOAD_ERROR }}</small>
            <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="catalogs.loadCategories()" />
          } @else {
            <p-select [inputId]="'oc-cat-' + index()" formControlName="categoriaActivo" [options]="categoryOptions()"
              optionLabel="label" optionValue="value" [filter]="true" filterBy="label" [loading]="categories.estado === 'loading'"
              [emptyMessage]="ui.CATEGORY_EMPTY" appendTo="body" />
          }
        </app-form-field>
        @if (productId() === null) {
          <app-form-field [label]="ui.DESCRIPTION" [for]="'oc-adesc-' + index()" [control]="controls().descripcion"
            [error]="errors().of('lineas.' + index() + '.descripcion')" [messages]="{ required: ui.REQUIRED.DESCRIPTION }">
            <input pInputText [id]="'oc-adesc-' + index()" formControlName="descripcion" maxlength="250" />
          </app-form-field>
        }
      }
      @if (tipo() === 'SERVICIO' || tipo() === 'GASTO') {
        <app-form-field [label]="ui.ACCOUNT" [for]="'oc-cta-' + index()"
          [control]="catalogs.accounts().estado === 'forbidden' ? null : controls().cuentaContable"
          [error]="errors().of('lineas.' + index() + '.cuentaContable')" [messages]="{ required: ui.REQUIRED.ACCOUNT }">
          @let accounts = catalogs.accounts();
          @if (accounts.estado === 'forbidden') {
            <input pInputText [id]="'oc-cta-' + index()" [value]="controls().cuentaContable.value ?? ''" readonly />
            <small class="field-error">{{ ui.ACCOUNT_FORBIDDEN }}</small>
          } @else if (accounts.estado === 'error') {
            <small class="field-error" role="alert">{{ ui.LOAD_ERROR }}</small>
            <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="catalogs.loadAccounting()" />
          } @else {
            <p-select [inputId]="'oc-cta-' + index()" formControlName="cuentaContable" [options]="accountOptions()"
              optionLabel="label" optionValue="value" [filter]="true" filterBy="label" [loading]="accounts.estado === 'loading'"
              [placeholder]="ui.ACCOUNT_PLACEHOLDER" [emptyMessage]="ui.ACCOUNT_EMPTY" [virtualScroll]="accountOptions().length > 100"
              [virtualScrollItemSize]="38" appendTo="body" />
          }
        </app-form-field>
      }
      @if (catalogs.centers().estado === 'ready') {
        <app-form-field [label]="ui.CENTER" [for]="'oc-cc-' + index()" [error]="errors().of('lineas.' + index() + '.centroCostoId')">
          <p-select [inputId]="'oc-cc-' + index()" formControlName="centroCostoId" [options]="centerOptions()" optionLabel="label"
            optionValue="value" [filter]="true" filterBy="label" [showClear]="true" [emptyMessage]="ui.CENTER_EMPTY" appendTo="body" />
        </app-form-field>
      }
    </div>
    @if (productId() === null) {
      <label class="taxed" [formGroup]="line()"><p-checkbox formControlName="gravado" [binary]="true" /> {{ ui.TAXED }}</label>
    }
  `,
  styles: `
    :host { display: block; grid-column: 1 / -1; }
    .taxed { display: inline-flex; align-items: center; gap: 0.4rem; margin-top: 0.5rem; }
  `,
})
export class OrdenLineaExtrasComponent {
  readonly catalogs = inject(OrdenLineaCatalogos);
  readonly ui = LINEA_UI;
  readonly common = COMPRAS_UI.COMMON;

  readonly line = input.required<FormGroup>();
  readonly controls = input.required<LineExtrasControls>();
  readonly index = input.required<number>();
  readonly tipo = input.required<TipoLineaOrden>();
  readonly productId = input.required<number | null>();
  readonly account = input.required<string | null>();
  readonly errors = input.required<ServerFieldErrors>();

  // A saved account that no longer takes entries stays visible with its code.
  readonly accountOptions = computed(() => {
    const options = this.catalogs.accounts().items.filter(c => c.imputable && c.activa)
      .map(c => ({ value: c.codigo, label: `${c.codigo} · ${c.nombre}` }));
    const current = this.account();
    if (current && !options.some(o => o.value === current)) options.push({ value: current, label: current });
    return options;
  });
  readonly centerOptions = computed(() => this.catalogs.centers().items.filter(c => c.activo)
    .map(c => ({ value: c.id, label: `${c.codigo} · ${c.nombre}` })));
  readonly categoryOptions = computed(() => this.catalogs.categories().items.filter(c => c.activa)
    .map(c => ({ value: c.codigo, label: `${c.codigo} · ${c.nombre}` })));

  constructor() {
    effect(() => {
      const tipo = this.tipo();
      untracked(() => {
        this.catalogs.loadAccounting();
        if (tipo === 'ACTIVO_FIJO') this.catalogs.loadCategories();
      });
    });
  }
}
