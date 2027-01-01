import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { CONTA_UI, PLAN_UI } from '@core/constants';
import { ClaseCuenta, CuentaContable, NaturalezaCuenta } from '@core/models';
import { ContabilidadService } from '@core/services';
import { toIsoDate } from '../../compras/ordenes/orden-utils';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { command, resource } from '@shared/utils/resource';
import { CONTA_STYLES } from '../conta-styles';
import { accountLabel, flattenPlan } from './plan-tree';
import { businessNow } from '@core/utils/business-date';

const required = { nonNullable: true as const, validators: [Validators.required, notBlank] };
const flag = () => new FormControl(false, { nonNullable: true });

@Component({
  selector: 'app-plan-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, SelectModule,
    TableModule, TagModule, ToastModule, FormFieldComponent, LoadErrorComponent, RequiereDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <div class="action-buttons" *appRequiere="'contabilidad.plan.gestionar'">
        <p-button [label]="ui.SEED" icon="pi pi-download" severity="secondary" [outlined]="true" (onClick)="openSeed()" />
        <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="open(null)" />
      </div>
    </div>
    <section class="surface-panel">
      <div class="page-toolbar">
        <input pInputText type="search" size="32" [formControl]="search" [placeholder]="ui.SEARCH" [attr.aria-label]="ui.SEARCH" />
      </div>

      @if (accounts.error()) {
        <app-load-error [message]="accounts.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="rows()" [loading]="accounts.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.TITLE }}</th><th>{{ ui.CLASS }}</th><th>{{ ui.NATURE }}</th><th>{{ ui.REQUIRES }}</th>
              <th>{{ common.STATE }}</th><th><span class="sr-only">{{ common.ACTIONS }}</span></th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td [style.padding-left.rem]="0.5 + row.nivel * 1.25">
                @if (row.cuenta.imputable) { {{ row.label }} } @else { <strong>{{ row.label }}</strong> }
                @if (row.control) { <span class="muted block">{{ ui.CONTROL }} {{ row.control }}</span> }
              </td>
              <td>{{ row.clase }}</td>
              <td>{{ row.naturaleza }}</td>
              <td>{{ row.requires }}</td>
              <td><p-tag [value]="row.cuenta.activa ? common.ACTIVE : common.INACTIVE" [severity]="row.cuenta.activa ? 'success' : 'secondary'" /></td>
              <td class="num">
                <p-button *appRequiere="'contabilidad.plan.gestionar'" icon="pi pi-pencil" severity="secondary" [text]="true"
                  [ariaLabel]="ui.EDIT_TITLE(row.label)" (onClick)="open(row.cuenta)" />
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage>
            <tr><td colspan="6" class="empty-msg">{{ search.value ? ui.NO_MATCH : ui.EMPTY }}</td></tr>
          </ng-template>
        </p-table>
      }
    </section>

    <p-dialog [header]="editing() ? ui.EDIT_TITLE(editing()!.codigo) : ui.NEW" [(visible)]="visible" [modal]="true" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" class="form">
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <div class="form-grid">
          @if (!editing()) {
            <app-form-field [error]="saving.of('codigo')" [label]="common.CODE" for="codigo" [control]="form.controls.codigo">
              <input pInputText id="codigo" formControlName="codigo" maxlength="30" />
            </app-form-field>
          }
          <app-form-field [error]="saving.of('nombre')" [label]="common.NAME" for="nombre" [control]="form.controls.nombre">
            <input pInputText id="nombre" formControlName="nombre" maxlength="160" />
          </app-form-field>
          @if (!editing()) {
            <app-form-field [error]="saving.of('clase')" [label]="ui.CLASS" for="clase" [control]="form.controls.clase">
              <p-select inputId="clase" formControlName="clase" [options]="classes" optionLabel="label" optionValue="value" appendTo="body" />
            </app-form-field>
            <app-form-field [error]="saving.of('naturaleza')" [label]="ui.NATURE" for="naturaleza">
              <p-select inputId="naturaleza" formControlName="naturaleza" [options]="natures" optionLabel="label" optionValue="value"
                [showClear]="true" [placeholder]="ui.NATURE_AUTO" appendTo="body" />
            </app-form-field>
            <app-form-field [error]="saving.of('padreId')" [label]="ui.PARENT" for="padre">
              <p-select inputId="padre" formControlName="padreId" [options]="parents()" optionLabel="label" optionValue="value"
                [filter]="true" [showClear]="true" [placeholder]="ui.NO_PARENT" appendTo="body" />
            </app-form-field>
          }
          <app-form-field [error]="saving.of('cuentaControl')" [label]="ui.CONTROL" for="control">
            <p-select inputId="control" formControlName="cuentaControl" [options]="auxiliaries" optionLabel="label" optionValue="value"
              [showClear]="true" [placeholder]="ui.NO_CONTROL" appendTo="body" />
          </app-form-field>
        </div>
        <fieldset class="form-fieldset">
          <legend>{{ ui.REQUIRES }}</legend>
          @for (check of checks; track check.name) {
            <div class="form-check">
              <p-checkbox [inputId]="check.name" [formControlName]="check.name" [binary]="true" />
              <label [for]="check.name">{{ check.label }}</label>
            </div>
          }
          @if (!editing()) {
            <div class="form-check">
              <p-checkbox inputId="imputable" formControlName="imputable" [binary]="true" /><label for="imputable">{{ ui.POSTABLE }}</label>
            </div>
          } @else {
            <div class="form-check">
              <p-checkbox inputId="activa" formControlName="activa" [binary]="true" /><label for="activa">{{ ui.ACTIVE }}</label>
            </div>
          }
        </fieldset>
        <button type="submit" class="sr-only">{{ common.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="common.SAVE" [loading]="saving.busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>

    <p-dialog [header]="ui.SEED_TITLE" [(visible)]="seedVisible" [modal]="true" styleClass="dialog-sm">
      <p>{{ ui.SEED_HELP }}</p>
      @if (seeding.error()) { <p-message severity="error" role="alert" [text]="seeding.error()!" /> }
      <app-form-field [error]="seeding.of('vigenteDesde')" [label]="ui.SEED_FROM" for="vigencia" [control]="seedFrom">
        <input pInputText type="date" id="vigencia" [formControl]="seedFrom" />
      </app-form-field>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="seedVisible.set(false)" />
        <p-button [label]="ui.SEED" [loading]="seeding.busy()" (onClick)="seed()" />
      </ng-template>
    </p-dialog>
  `,
  styles: CONTA_STYLES,
})
export class PlanPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly toast = inject(MessageService);
  private readonly injector = inject(Injector);

  readonly ui = PLAN_UI;
  readonly common = CONTA_UI;
  readonly classes = Object.entries(CONTA_UI.CLASSES).map(([value, label]) => ({ value, label }));
  readonly natures = Object.entries(CONTA_UI.NATURES).map(([value, label]) => ({ value, label }));
  readonly auxiliaries = Object.entries(CONTA_UI.AUXILIARIES).map(([value, label]) => ({ value, label }));
  readonly checks = [
    { name: 'requiereTercero', label: PLAN_UI.THIRD_PARTY }, { name: 'requiereCentroCosto', label: PLAN_UI.COST_CENTER },
    { name: 'requiereProyecto', label: PLAN_UI.PROJECT }, { name: 'requiereSucursal', label: PLAN_UI.BRANCH },
  ] as const;
  readonly accounts = resource<CuentaContable[]>();
  readonly visible = signal(false);
  readonly seedVisible = signal(false);
  readonly editing = signal<CuentaContable | null>(null);
  readonly search = new FormControl('', { nonNullable: true });
  private readonly term = toSignal(this.search.valueChanges, { initialValue: '' });
  readonly seedFrom = new FormControl(toIsoDate(businessNow()), required);
  readonly form = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[0-9A-Za-z.-]{1,30}$/)] }),
    nombre: new FormControl('', required),
    clase: new FormControl<ClaseCuenta | null>(null, Validators.required),
    naturaleza: new FormControl<NaturalezaCuenta | null>(null),
    padreId: new FormControl<number | null>(null),
    cuentaControl: new FormControl<string | null>(null),
    imputable: flag(), activa: flag(), requiereTercero: flag(), requiereCentroCosto: flag(), requiereProyecto: flag(),
    requiereSucursal: flag(),
  });

  readonly rows = computed(() => {
    const term = this.term().trim().toLowerCase();
    return flattenPlan(this.accounts.data() ?? [])
      .filter(({ cuenta }) => !term || accountLabel(cuenta).toLowerCase().includes(term))
      .map(({ cuenta, nivel }) => ({
        cuenta,
        nivel: term ? 0 : nivel,
        label: accountLabel(cuenta),
        clase: CONTA_UI.CLASSES[cuenta.clase],
        naturaleza: CONTA_UI.NATURES[cuenta.naturaleza],
        control: cuenta.cuentaControl ? CONTA_UI.AUXILIARIES[cuenta.cuentaControl as keyof typeof CONTA_UI.AUXILIARIES] ?? cuenta.cuentaControl : null,
        requires: this.checks.filter(check => cuenta[check.name]).map(check => check.label).join(', '),
      }));
  });

  readonly parents = computed(() => flattenPlan(this.accounts.data() ?? [])
    .filter(({ cuenta }) => !cuenta.imputable)
    .map(({ cuenta }) => ({ value: cuenta.id, label: accountLabel(cuenta) })));

  readonly saving = command(['codigo', 'nombre', 'clase', 'naturaleza', 'padreId', 'cuentaControl'], this.form);

  readonly seeding = command(['vigenteDesde'], this.seedFrom);

  constructor() {
    this.load();
  }

  load(): void {
    this.accounts.load(this.api.cuentas());
  }

  open(account: CuentaContable | null): void {
    this.editing.set(account);
    this.saving.reset();
    this.form.reset();
    if (account) this.form.patchValue(account);
    else this.form.controls.imputable.setValue(true);
    for (const name of ['codigo', 'clase'] as const) {
      if (account) this.form.controls[name].disable();
      else this.form.controls[name].enable();
    }
    this.visible.set(true);
  }

  openSeed(): void {
    this.seeding.reset();
    this.seedVisible.set(true);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const account = this.editing();
    const request = account
      ? this.api.actualizarCuenta(account.id, {
        version: account.version, nombre: value.nombre.trim(), cuentaControl: value.cuentaControl, activa: value.activa,
        requiereTercero: value.requiereTercero, requiereCentroCosto: value.requiereCentroCosto,
        requiereProyecto: value.requiereProyecto, requiereSucursal: value.requiereSucursal,
      })
      : this.api.crearCuenta({
        codigo: value.codigo, nombre: value.nombre.trim(), padreId: value.padreId, clase: value.clase!, naturaleza: value.naturaleza,
        imputable: value.imputable, cuentaControl: value.cuentaControl, requiereTercero: value.requiereTercero,
        requiereCentroCosto: value.requiereCentroCosto, requiereProyecto: value.requiereProyecto,
        requiereSucursal: value.requiereSucursal,
      });
    this.saving.run(request, () => {
      this.visible.set(false);
      this.toast.add({ severity: 'success', summary: this.ui.SAVED });
      this.load();
    });
  }

  seed(): void {
    if (this.seedFrom.invalid) return this.seedFrom.markAsTouched();
    this.seeding.run(this.api.sembrar(this.seedFrom.value), result => {
      this.seedVisible.set(false);
      this.toast.add({ severity: 'success', summary: this.ui.SEED_DONE(result.cuentasCreadas, result.reglasCreadas), life: 6000 });
      this.load();
    });
  }
}
