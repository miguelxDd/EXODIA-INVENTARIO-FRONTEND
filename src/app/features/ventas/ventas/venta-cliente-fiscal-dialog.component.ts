import { ChangeDetectionStrategy, Component, Injector, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { CATALOGO_UI, VENTAS_FISCAL_UI, VENTAS_UI } from '@core/constants';
import { DatosFiscalesRequest, TerceroResponse } from '@core/models';
import { TerceroService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { SvAddressComponent } from '@shared/components/sv-address/sv-address.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { svAddressControls } from '@shared/forms/sv-address';
import { command, resource } from '@shared/utils/resource';

const FIELDS = ['numDocumento', 'nrc', 'codActividad', 'descActividad', 'departamento', 'municipio', 'distrito',
  'complemento', 'correo'] as const;

const text = (...validators: ValidatorFn[]) =>
  new FormControl('', { nonNullable: true, validators });

/** Lo que Hacienda valida del receptor, para quien no puede editar la ficha completa. */
@Component({
  selector: 'app-venta-cliente-fiscal-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, TextareaModule,
    FormFieldComponent, SvAddressComponent],
  template: `
    <p-dialog [header]="ui.CORRECT_CUSTOMER" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-lg">
      @if (customer.error()) {
        <div class="stack" role="alert">
          <p-message severity="error" [text]="texts.LOAD_ERROR + ' ' + customer.error()" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      }
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (saving.error()) { <p-message class="form-alert" severity="error" [text]="saving.error()!" role="alert" /> }
        @if (unchanged()) { <p-message class="form-alert" severity="warn" [text]="texts.NO_CHANGES" role="alert" /> }
        <p class="muted">{{ customer.data()?.nombre }}. {{ texts.HINT }}</p>
        <div class="form-grid">
          <app-form-field [label]="documentLabel()" for="cf-doc" [control]="form.controls.numDocumento"
            [error]="saving.of('numDocumento')" [messages]="{ pattern: invalidFormat }">
            <input id="cf-doc" pInputText formControlName="numDocumento" maxlength="30" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="labels.NRC" for="cf-nrc" [control]="form.controls.nrc" [error]="saving.of('nrc')">
            <input id="cf-nrc" pInputText formControlName="nrc" maxlength="20" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="labels.ACTIVITY_CODE" for="cf-cod" [control]="form.controls.codActividad"
            [error]="saving.of('codActividad')">
            <input id="cf-cod" pInputText formControlName="codActividad" maxlength="10" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="labels.ACTIVITY_DESC" for="cf-desc" [control]="form.controls.descActividad"
            [error]="saving.of('descActividad')">
            <input id="cf-desc" pInputText formControlName="descActividad" maxlength="250" autocomplete="off" />
          </app-form-field>
        </div>
        <app-sv-address [form]="form" idPrefix="cf" [serverError]="saving.of" />
        <app-form-field [label]="labels.EMAIL" for="cf-correo" [control]="form.controls.correo" [error]="saving.of('correo')">
          <input id="cf-correo" pInputText formControlName="correo" maxlength="100" autocomplete="off" type="email" />
        </app-form-field>
        <app-form-field [label]="texts.REASON" for="cf-motivo" [control]="form.controls.motivo" [error]="saving.of('motivo')">
          <textarea pTextarea id="cf-motivo" formControlName="motivo" rows="2" maxlength="500"></textarea>
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="texts.SUBMIT" icon="pi pi-check" [loading]="saving.busy()"
          [disabled]="!customer.data() || customer.loading()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .muted { margin: 0; color: var(--p-text-muted-color); }
  `,
})
export class VentaClienteFiscalDialogComponent {
  private readonly injector = inject(Injector);
  private readonly terceros = inject(TerceroService);

  readonly customerId = input.required<number>();
  readonly visible = model(false);
  readonly done = output<void>();

  readonly ui = VENTAS_FISCAL_UI;
  readonly texts = VENTAS_FISCAL_UI.CUSTOMER_DIALOG;
  readonly common = VENTAS_UI.COMMON;
  readonly labels = CATALOGO_UI.PARTIES.FIELDS;
  readonly invalidFormat = CATALOGO_UI.COMMON.INVALID_FORMAT;
  readonly unchanged = signal(false);

  readonly form = new FormGroup({
    numDocumento: text(Validators.required, Validators.pattern(/^[A-Za-z0-9][A-Za-z0-9 -]{0,29}$/)),
    nrc: text(Validators.maxLength(20)),
    codActividad: text(Validators.maxLength(10)),
    descActividad: text(Validators.maxLength(250)),
    ...svAddressControls(),
    correo: text(Validators.email, Validators.maxLength(100)),
    motivo: text(Validators.required, Validators.maxLength(500)),
  });
  readonly customer = resource<TerceroResponse>();
  readonly saving = command([...FIELDS, 'motivo'], this.form);

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => this.load());
    });
  }

  load(): void {
    this.form.reset();
    this.saving.reset();
    this.unchanged.set(false);
    this.customer.data.set(null);
    this.customer.load(this.terceros.obtenerPorId(this.customerId()), customer =>
      this.form.patchValue(Object.fromEntries(FIELDS.map(field => [field, customer[field] ?? '']))));
  }

  documentLabel(): string {
    const type = CATALOGO_UI.PARTIES.DOC_TYPES.find(t => t.value === this.customer.data()?.tipoDocumento);
    return type ? `${this.labels.DOC_NUMBER} · ${type.label}` : this.labels.DOC_NUMBER;
  }

  submit(): void {
    const customer = this.customer.data();
    if (!customer) return;
    this.unchanged.set(false);
    const values = this.form.getRawValue();
    if (this.form.invalid || !values.motivo.trim()) {
      if (!values.motivo.trim()) this.form.controls.motivo.setValue('');
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const changes = Object.fromEntries(FIELDS
      .filter(field => values[field].trim() !== (customer[field] ?? ''))
      .map(field => [field, values[field].trim()]));
    if (!Object.keys(changes).length) {
      this.unchanged.set(true);
      return;
    }
    const request: DatosFiscalesRequest = { ...changes, version: customer.version, motivo: values.motivo.trim() };
    this.saving.run(this.terceros.corregirDatosFiscales(customer.id, request), () => {
      this.visible.set(false);
      this.done.emit();
    }, failure => {
      // Otra persona cambió la ficha: se vuelve a leer para corregir sobre lo vigente.
      const { errores } = readApiError(failure);
      if ((failure as { status?: number }).status === 409 && !errores.length) {
        this.customer.load(this.terceros.obtenerPorId(customer.id));
      }
    });
  }
}
