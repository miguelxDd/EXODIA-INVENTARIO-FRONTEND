import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { BodegaService } from '@core/services';
import { COUNTRY_SUGGESTIONS, UI_MESSAGES, ALMACENES_UI } from '@core/constants';
import { ActualizarBodegaRequest, BodegaResponse, CrearBodegaRequest } from '@core/models';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';

import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';

type BodegaForm = FormGroup<{
  codigo: FormControl<string>;
  nombre: FormControl<string>;
  direccion: FormControl<string>;
  ciudad: FormControl<string>;
  pais: FormControl<string>;
  esProductoTerminado: FormControl<boolean>;
  esConsignacion: FormControl<boolean>;
  regimenTemperatura: FormControl<string>;
  tipoOperacion: FormControl<string>;
  capacidadAreaM2: FormControl<number | null>;
  capacidadVolumenM3: FormControl<number | null>;
  capacidadPesoKg: FormControl<number | null>;
  muellesCarga: FormControl<number | null>;
  telefono: FormControl<string>;
  email: FormControl<string>;
  contactoResponsable: FormControl<string>;
  horarioOperacion: FormControl<string>;
}>;

type BodegaRow = BodegaResponse & {
  direccionLabel: string;
  ciudadLabel: string;
  paisLabel: string;
  productoTerminadoLabel: string;
  consignacionLabel: string;
};

const BODEGA_LIMITS = {
  CODE: 30,
  NAME: 200,
  ADDRESS: 500,
  CITY: 100,
  COUNTRY: 100,
  PHONE: 30,
  EMAIL: 200,
  CONTACT: 200,
  SCHEDULE: 200,
} as const;

@Component({
  selector: 'app-bodegas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, TableModule, ButtonModule, ConfirmDialogModule, DialogModule,
    InputTextModule, InputNumberModule, SelectModule, CheckboxModule,
    ProgressSpinnerModule, MessageModule, ToastModule, TooltipModule,
    AutoCompleteModule, TextareaModule,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="abrirDialogo()" />
    </div>

    @if (cargando()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (error()) {
      <p-message severity="error" [text]="error()!" />
    } @else {
      <div class="surface-panel">
        <p-table [value]="rows()" [rowHover]="true" styleClass="p-datatable-sm">
          <ng-template pTemplate="header">
            <tr>
              <th>{{ common.CODE }}</th>
              <th>{{ common.NAME }}</th>
              <th>{{ ui.ADDRESS }}</th>
              <th>{{ ui.CITY }}</th>
              <th>{{ ui.COUNTRY }}</th>
              <th>
                {{ ui.FINISHED_PRODUCT_SHORT }}
                <i class="pi pi-info-circle info-icon" [pTooltip]="ui.FINISHED_PRODUCT_TOOLTIP" tooltipPosition="top"></i>
              </th>
              <th>
                {{ ui.CONSIGNMENT }}
                <i class="pi pi-info-circle info-icon" [pTooltip]="ui.CONSIGNMENT_TOOLTIP" tooltipPosition="top"></i>
              </th>
              <th style="width: 6rem"></th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-b>
            <tr>
              <td><code>{{ b.codigo }}</code></td>
              <td>{{ b.nombre }}</td>
              <td>{{ b.direccionLabel }}</td>
              <td>{{ b.ciudadLabel }}</td>
              <td>{{ b.paisLabel }}</td>
              <td>{{ b.productoTerminadoLabel }}</td>
              <td>{{ b.consignacionLabel }}</td>
              <td>
                <div class="action-buttons">
                  <p-button
                    icon="pi pi-pencil"
                    [text]="true"
                    [rounded]="true"
                    severity="secondary"
                    [pTooltip]="common.EDIT"
                    tooltipPosition="top"
                    (onClick)="abrirEdicion(b)"
                  />
                  <p-button
                    icon="pi pi-trash"
                    [text]="true"
                    [rounded]="true"
                    severity="danger"
                    [pTooltip]="common.DEACTIVATE"
                    tooltipPosition="top"
                    (onClick)="confirmarDesactivar(b)"
                  />
                </div>
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="8" class="empty-msg">{{ ui.EMPTY }}</td></tr>
          </ng-template>
        </p-table>
      </div>
    }

    <p-dialog
      [header]="editingId() ? ui.EDIT_TITLE : ui.NEW_TITLE"
      [(visible)]="dialogoVisible"
      [modal]="true"
      [draggable]="false"
      styleClass="dialog-lg"
      (onHide)="resetDialog()"
    >
      <form class="form" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        @if (saveError()) {
          <p-message class="form-alert" severity="error" [text]="saveError()!" />
        }

        <app-form-section [heading]="ui.SECTIONS.IDENTITY" [description]="ui.SECTIONS.IDENTITY_HELP">
          <div class="form-grid">
            <app-form-field [label]="common.CODE" for="bodega-codigo" [control]="form.controls.codigo"
              [hint]="editingId() ? 'El código no se puede cambiar.' : codeHelp">
              <input id="bodega-codigo" pInputText formControlName="codigo" [readonly]="!!editingId()" maxlength="30"
                [placeholder]="ui.PLACEHOLDERS.CODE" autocomplete="off" (input)="normalizeCode()" />
            </app-form-field>
            <app-form-field [label]="common.NAME" for="bodega-nombre" [control]="form.controls.nombre">
              <input id="bodega-nombre" pInputText formControlName="nombre" maxlength="200" [placeholder]="ui.PLACEHOLDERS.NAME" />
            </app-form-field>
            <app-form-field [label]="ui.OPERATION_TYPE" for="bodega-tipo-operacion">
              <p-select inputId="bodega-tipo-operacion" formControlName="tipoOperacion" [options]="tipoOperacionOpciones"
                optionLabel="label" optionValue="value" [placeholder]="common.UNDEFINED" [showClear]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.TEMPERATURE" for="bodega-regimen">
              <p-select inputId="bodega-regimen" formControlName="regimenTemperatura" [options]="regimenOpciones"
                optionLabel="label" optionValue="value" [placeholder]="common.UNDEFINED" [showClear]="true" appendTo="body" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [heading]="ui.SECTIONS.CONTACT" [description]="ui.SECTIONS.CONTACT_HELP">
          <div class="form-grid">
            <app-form-field class="span-full" [label]="ui.ADDRESS" for="bodega-direccion" [control]="form.controls.direccion">
              <textarea id="bodega-direccion" pTextarea formControlName="direccion" rows="2" maxlength="500"
                [placeholder]="ui.PLACEHOLDERS.ADDRESS" autocomplete="street-address"></textarea>
            </app-form-field>
            <app-form-field [label]="ui.CITY" for="bodega-ciudad" [control]="form.controls.ciudad">
              <input id="bodega-ciudad" pInputText formControlName="ciudad" maxlength="100" [placeholder]="ui.PLACEHOLDERS.CITY"
                autocomplete="address-level2" />
            </app-form-field>
            <app-form-field [label]="ui.COUNTRY" for="bodega-pais" [hint]="countryHelp">
              <p-autocomplete inputId="bodega-pais" formControlName="pais" [suggestions]="filteredCountrySuggestions()"
                (completeMethod)="filterCountrySuggestions($event)" [dropdown]="true" dropdownIcon="pi pi-chevron-down"
                [placeholder]="ui.PLACEHOLDERS.COUNTRY" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.CONTACT_PERSON" for="bodega-responsable" [control]="form.controls.contactoResponsable">
              <input id="bodega-responsable" pInputText formControlName="contactoResponsable" maxlength="200"
                [placeholder]="ui.PLACEHOLDERS.CONTACT_PERSON" />
            </app-form-field>
            <app-form-field [label]="ui.PHONE" for="bodega-telefono" [control]="form.controls.telefono">
              <input id="bodega-telefono" pInputText type="tel" formControlName="telefono" maxlength="30"
                [placeholder]="ui.PLACEHOLDERS.PHONE" autocomplete="tel" />
            </app-form-field>
            <app-form-field [label]="ui.EMAIL" for="bodega-email" [control]="form.controls.email">
              <input id="bodega-email" pInputText type="email" formControlName="email" maxlength="200"
                [placeholder]="ui.PLACEHOLDERS.EMAIL" autocomplete="email" />
            </app-form-field>
            <app-form-field [label]="ui.SCHEDULE" for="bodega-horario" [control]="form.controls.horarioOperacion">
              <input id="bodega-horario" pInputText formControlName="horarioOperacion" maxlength="200"
                [placeholder]="ui.PLACEHOLDERS.SCHEDULE" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [heading]="ui.SECTIONS.OPERATION" [description]="ui.SECTIONS.OPERATION_HELP">
          <div class="form-grid">
            <div class="form-check">
              <p-checkbox inputId="bodega-producto-terminado" formControlName="esProductoTerminado" [binary]="true" />
              <label for="bodega-producto-terminado">{{ ui.FINISHED_PRODUCT }}
                <span class="field-hint">{{ ui.FINISHED_PRODUCT_HINT }}</span>
              </label>
            </div>
            <div class="form-check">
              <p-checkbox inputId="bodega-consignacion" formControlName="esConsignacion" [binary]="true" />
              <label for="bodega-consignacion">{{ ui.CONSIGNMENT }}
                <span class="field-hint">{{ ui.CONSIGNMENT_HINT }}</span>
              </label>
            </div>
          </div>
          <div class="form-grid form-grid--4">
            <app-form-field [label]="ui.AREA" for="bodega-area">
              <p-inputnumber inputId="bodega-area" formControlName="capacidadAreaM2" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.AREA" />
            </app-form-field>
            <app-form-field [label]="ui.VOLUME" for="bodega-volumen">
              <p-inputnumber inputId="bodega-volumen" formControlName="capacidadVolumenM3" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.VOLUME" />
            </app-form-field>
            <app-form-field [label]="ui.WEIGHT" for="bodega-peso">
              <p-inputnumber inputId="bodega-peso" formControlName="capacidadPesoKg" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.WEIGHT" />
            </app-form-field>
            <app-form-field [label]="ui.DOCKS" for="bodega-muelles">
              <p-inputnumber inputId="bodega-muelles" formControlName="muellesCarga" [min]="0" [maxFractionDigits]="0" [placeholder]="ui.PLACEHOLDERS.DOCKS" />
            </app-form-field>
          </div>
        </app-form-section>
      </form>
      <ng-template pTemplate="footer">
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogoVisible = false" />
        <p-button [label]="editingId() ? common.SAVE : common.CREATE" icon="pi pi-check" (onClick)="guardar()" [loading]="guardando()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .info-icon { font-size: 0.8rem; color: var(--p-text-muted-color); cursor: help; margin-left: 0.3rem; }
  `],
})
export class BodegasPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ALMACENES_UI.BODEGAS;
  readonly common = ALMACENES_UI.COMMON;
  private readonly bodegaService = inject(BodegaService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  private readonly injector = inject(Injector);

  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly codeHelp = UI_MESSAGES.BODEGA_CODE_HELP;
  readonly countryHelp = UI_MESSAGES.BODEGA_COUNTRY_HELP;
  readonly countrySuggestions = [...COUNTRY_SUGGESTIONS];
  readonly filteredCountrySuggestions = signal<string[]>([...COUNTRY_SUGGESTIONS]);
  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly rows = computed<BodegaRow[]>(() =>
    this.bodegas().map(item => ({
      ...item,
      direccionLabel: item.direccion || this.emptyValue,
      ciudadLabel: item.ciudad || this.emptyValue,
      paisLabel: item.pais || this.emptyValue,
      productoTerminadoLabel: item.esProductoTerminado ? this.common.YES : this.common.NO,
      consignacionLabel: item.esConsignacion ? this.common.YES : this.common.NO,
    })),
  );
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly submitted = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editingId = signal<number | null>(null);

  dialogoVisible = false;

  readonly form: BodegaForm = new FormGroup({
    codigo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(BODEGA_LIMITS.CODE)],
    }),
    nombre: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBlank, Validators.maxLength(BODEGA_LIMITS.NAME)],
    }),
    direccion: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.ADDRESS)] }),
    ciudad: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.CITY)] }),
    pais: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.COUNTRY)] }),
    esProductoTerminado: new FormControl(false, { nonNullable: true }),
    esConsignacion: new FormControl(false, { nonNullable: true }),
    regimenTemperatura: new FormControl('', { nonNullable: true }),
    tipoOperacion: new FormControl('', { nonNullable: true }),
    capacidadAreaM2: new FormControl<number | null>(null),
    capacidadVolumenM3: new FormControl<number | null>(null),
    capacidadPesoKg: new FormControl<number | null>(null),
    muellesCarga: new FormControl<number | null>(null),
    telefono: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.PHONE)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.EMAIL), Validators.email] }),
    contactoResponsable: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.CONTACT)] }),
    horarioOperacion: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(BODEGA_LIMITS.SCHEDULE)] }),
  });

  readonly regimenOpciones = [...ALMACENES_UI.BODEGAS.TEMPERATURE_OPTIONS];
  readonly tipoOperacionOpciones = [...ALMACENES_UI.BODEGAS.OPERATION_TYPE_OPTIONS];

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.bodegaService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.bodegas.set(data);
        this.cargando.set(false);
      },
      error: (err: any) => {
        this.error.set(err?.userMessage ?? UI_MESSAGES.LOAD_BODEGAS);
        this.cargando.set(false);
      },
    });
  }

  abrirDialogo(): void {
    this.resetDialog();
    this.editingId.set(null);
    this.filteredCountrySuggestions.set(this.countrySuggestions);
    this.dialogoVisible = true;
  }

  abrirEdicion(bodega: BodegaResponse): void {
    this.resetDialog();
    this.editingId.set(bodega.id);
    this.form.patchValue({
      codigo: bodega.codigo,
      nombre: bodega.nombre,
      direccion: bodega.direccion ?? '',
      ciudad: bodega.ciudad ?? '',
      pais: bodega.pais ?? '',
      esProductoTerminado: bodega.esProductoTerminado ?? false,
      esConsignacion: bodega.esConsignacion ?? false,
      regimenTemperatura: bodega.regimenTemperatura ?? '',
      tipoOperacion: bodega.tipoOperacion ?? '',
      capacidadAreaM2: bodega.capacidadAreaM2 ?? null,
      capacidadVolumenM3: bodega.capacidadVolumenM3 ?? null,
      capacidadPesoKg: bodega.capacidadPesoKg ?? null,
      muellesCarga: bodega.muellesCarga ?? null,
      telefono: bodega.telefono ?? '',
      email: bodega.email ?? '',
      contactoResponsable: bodega.contactoResponsable ?? '',
      horarioOperacion: bodega.horarioOperacion ?? '',
    });
    this.filteredCountrySuggestions.set(this.countrySuggestions);
    this.dialogoVisible = true;
  }

  guardar(): void {
    this.submitted.set(true);
    this.saveError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }

    this.guardando.set(true);
    const id = this.editingId();

    if (id) {
      this.bodegaService.actualizar(id, this.buildUpdateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.UPDATED, detail: UI_MESSAGES.UPDATE_BODEGA_SUCCESS });
          this.resetDialog();
          this.cargar();
        },
        error: (err: any) => {
          this.saveError.set(err?.userMessage ?? UI_MESSAGES.UPDATE_BODEGA);
          this.guardando.set(false);
        },
      });
    } else {
      this.bodegaService.crear(this.buildCreateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.CREATED, detail: UI_MESSAGES.CREATE_BODEGA_SUCCESS });
          this.resetDialog();
          this.cargar();
        },
        error: (err: any) => {
          this.saveError.set(err?.userMessage ?? UI_MESSAGES.CREATE_BODEGA);
          this.guardando.set(false);
        },
      });
    }
  }

  confirmarDesactivar(bodega: BodegaResponse): void {
    this.confirmationService.confirm({
      message: UI_MESSAGES.DEACTIVATE_BODEGA_CONFIRM,
      header: this.common.DEACTIVATE_TITLE(bodega.nombre),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.common.DEACTIVATE,
      rejectLabel: this.common.CANCEL,
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.desactivar(bodega.id),
    });
  }

  resetDialog(): void {
    this.form.reset({
      codigo: '', nombre: '', direccion: '', ciudad: '', pais: '',
      esProductoTerminado: false, esConsignacion: false,
      regimenTemperatura: '', tipoOperacion: '',
      capacidadAreaM2: null, capacidadVolumenM3: null, capacidadPesoKg: null, muellesCarga: null,
      telefono: '', email: '', contactoResponsable: '', horarioOperacion: '',
    });
    this.filteredCountrySuggestions.set(this.countrySuggestions);
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.submitted.set(false);
    this.saveError.set(null);
    this.editingId.set(null);
  }

  normalizeCode(): void {
    const control = this.form.controls.codigo;
    const normalizedValue = control.value.toUpperCase().replace(/\s+/g, '-');

    if (normalizedValue !== control.value) {
      control.setValue(normalizedValue, { emitEvent: false });
    }
  }

  filterCountrySuggestions(event: { query?: string }): void {
    const query = (event.query ?? '').trim().toLocaleLowerCase();

    if (!query) {
      this.filteredCountrySuggestions.set(this.countrySuggestions);
      return;
    }

    this.filteredCountrySuggestions.set(
      this.countrySuggestions.filter(country => country.toLocaleLowerCase().includes(query)),
    );
  }

  private desactivar(id: number): void {
    this.bodegaService.desactivar(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: this.ui.DEACTIVATED, detail: UI_MESSAGES.DEACTIVATE_BODEGA_SUCCESS });
        this.cargar();
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: this.common.ERROR, detail: err?.userMessage ?? UI_MESSAGES.DEACTIVATE_BODEGA });
      },
    });
  }

  private buildCreateRequest(): CrearBodegaRequest {
    const v = this.form.getRawValue();
    return {
      codigo: v.codigo.trim().toUpperCase(),
      nombre: v.nombre.trim(),
      direccion: this.opt(v.direccion), ciudad: this.opt(v.ciudad), pais: this.opt(v.pais),
      esProductoTerminado: v.esProductoTerminado, esConsignacion: v.esConsignacion,
      regimenTemperatura: this.opt(v.regimenTemperatura),
      tipoOperacion: this.opt(v.tipoOperacion),
      capacidadAreaM2: v.capacidadAreaM2 ?? undefined,
      capacidadVolumenM3: v.capacidadVolumenM3 ?? undefined,
      capacidadPesoKg: v.capacidadPesoKg ?? undefined,
      muellesCarga: v.muellesCarga ?? undefined,
      telefono: this.opt(v.telefono),
      email: this.opt(v.email),
      contactoResponsable: this.opt(v.contactoResponsable),
      horarioOperacion: this.opt(v.horarioOperacion),
    };
  }

  private buildUpdateRequest(): ActualizarBodegaRequest {
    const v = this.form.getRawValue();
    return {
      nombre: v.nombre.trim(),
      direccion: this.opt(v.direccion), ciudad: this.opt(v.ciudad), pais: this.opt(v.pais),
      esProductoTerminado: v.esProductoTerminado, esConsignacion: v.esConsignacion,
      regimenTemperatura: this.opt(v.regimenTemperatura),
      tipoOperacion: this.opt(v.tipoOperacion),
      capacidadAreaM2: v.capacidadAreaM2 ?? undefined,
      capacidadVolumenM3: v.capacidadVolumenM3 ?? undefined,
      capacidadPesoKg: v.capacidadPesoKg ?? undefined,
      muellesCarga: v.muellesCarga ?? undefined,
      telefono: this.opt(v.telefono),
      email: this.opt(v.email),
      contactoResponsable: this.opt(v.contactoResponsable),
      horarioOperacion: this.opt(v.horarioOperacion),
    };
  }

  // A cleared p-select writes null even into a non-nullable control.
  private opt(value: string | null): string | undefined {
    const t = value?.trim();
    return t || undefined;
  }
}
