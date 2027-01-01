import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal, Injector } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ADMINISTRACION_UI } from '@core/constants';
import type { EmpresaRequest, EmpresaResponse } from '@core/models';
import { EmpresaService, SessionService } from '@core/services';
import { adminErrorMessage } from '../admin-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { readApiError } from '@core/utils/api-error';
import { tenantUrl } from '@core/utils/tenant-host';
import { COMPANY_STATE } from '@core/constants/tenant.constants';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { subdomainValidator } from '@shared/forms/subdomain.validator';

type CompanyForm = FormGroup<{
  codigo: FormControl<string>;
  razonSocial: FormControl<string>;
  nombreComercial: FormControl<string>;
  nit: FormControl<string>;
  nrc: FormControl<string>;
  giro: FormControl<string>;
  direccion: FormControl<string>;
  telefono: FormControl<string>;
  correo: FormControl<string>;
  prefijoGs1: FormControl<string>;
  digitoExtensionSscc: FormControl<number | null>;
  subdominio: FormControl<string>;
  suspensionSoloLectura: FormControl<boolean>;
}>;

const nonNull = { nonNullable: true } as const;

@Component({
  selector: 'app-identidad-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, FormSectionComponent, ReactiveFormsModule, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, ProgressSpinnerModule, TagModule, TextareaModule, RequiereDeshabilitarDirective],
  template: `
    @if (company(); as c) {
      <p class="state">{{ ui.STATE }}: <p-tag [value]="state().label" [severity]="state().severity" /></p>
    }

    @if (loading()) {
      <div class="loading-center" role="status" aria-live="polite"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()" />
      <p-button class="retry" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
    } @else {
      <form class="form form-page" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()" /> }
        @if (conflict()) {
          <p-button class="reload" type="button" [label]="ui.RELOAD" icon="pi pi-refresh" severity="secondary" (onClick)="reload()" />
        }
        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.IDENTITY">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('codigo')" [label]="labels.codigo" for="emp-codigo" [control]="form.controls.codigo" [hint]="ui.CODE_HELP">
              <input id="emp-codigo" pInputText formControlName="codigo" maxlength="20" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('razonSocial')" [label]="labels.razonSocial" for="emp-razon" [control]="form.controls.razonSocial">
              <input id="emp-razon" pInputText formControlName="razonSocial" maxlength="250" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('nombreComercial')" class="span-full" [label]="labels.nombreComercial" for="emp-comercial" [control]="form.controls.nombreComercial" [hint]="ui.TRADE_NAME_HELP">
              <input id="emp-comercial" pInputText formControlName="nombreComercial" maxlength="250" autocomplete="off" />
            </app-form-field>
          </div>
        </app-form-section>
        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.FISCAL">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('nit')" [label]="labels.nit" for="emp-nit" [control]="form.controls.nit">
              <input id="emp-nit" pInputText formControlName="nit" maxlength="20" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('nrc')" [label]="labels.nrc" for="emp-nrc" [control]="form.controls.nrc">
              <input id="emp-nrc" pInputText formControlName="nrc" maxlength="20" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('giro')" class="span-full" [label]="labels.giro" for="emp-giro" [control]="form.controls.giro">
              <input id="emp-giro" pInputText formControlName="giro" maxlength="250" autocomplete="off" />
            </app-form-field>
          </div>
        </app-form-section>
        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.CONTACT">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('direccion')" class="span-full" [label]="labels.direccion" for="emp-direccion" [control]="form.controls.direccion">
              <textarea id="emp-direccion" pTextarea formControlName="direccion" rows="2" maxlength="400"></textarea>
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('telefono')" [label]="labels.telefono" for="emp-telefono" [control]="form.controls.telefono">
              <input id="emp-telefono" pInputText formControlName="telefono" maxlength="30" autocomplete="off" inputmode="tel" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('correo')" [label]="labels.correo" for="emp-correo" [control]="form.controls.correo">
              <input id="emp-correo" pInputText formControlName="correo" maxlength="150" autocomplete="off" inputmode="email" />
            </app-form-field>
          </div>
        </app-form-section>
        <app-form-section [panel]="true" [level]="2" [heading]="ui.ACCESS_SECTION">
          <div class="form-grid form-grid--1">
            <app-form-field [error]="subdomainError()" [label]="ui.SUBDOMAIN" for="emp-subdominio" [control]="form.controls.subdominio"
              [hint]="canEditSubdomain() ? ui.SUBDOMAIN_HELP : ui.SUBDOMAIN_READONLY"
              [messages]="{ subdomain: ui.SUBDOMAIN_INVALID, reserved: ui.SUBDOMAIN_RESERVED }">
              <input id="emp-subdominio" pInputText formControlName="subdominio" maxlength="40" autocomplete="off"
                autocapitalize="none" spellcheck="false" />
            </app-form-field>
            <p class="preview" aria-live="polite">
              @if (previewUrl(); as url) { {{ ui.SUBDOMAIN_PREVIEW }} <code>{{ url }}</code> } @else { {{ ui.SUBDOMAIN_EMPTY }} }
            </p>
            <div>
              <label class="form-check" for="emp-solo-lectura">
                <p-checkbox inputId="emp-solo-lectura" formControlName="suspensionSoloLectura" [binary]="true" />
                <span>{{ ui.READ_ONLY_ON_SUSPENSION }}</span>
              </label>
              <small class="field-hint">{{ canEditSuspension() ? ui.READ_ONLY_ON_SUSPENSION_HELP : ui.SUSPENSION_READONLY }}</small>
            </div>
          </div>
        </app-form-section>
        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.GS1">
          @if (!canEditIdentity()) { <p class="field-hint">{{ ui.GS1_READONLY }}</p> }
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('prefijoGs1')" [label]="labels.prefijoGs1" for="emp-gs1" [control]="form.controls.prefijoGs1" [hint]="ui.GS1_PREFIX_HELP" [messages]="{ pattern: ui.GS1_PREFIX_ERROR }">
              <input id="emp-gs1" pInputText formControlName="prefijoGs1" maxlength="11" autocomplete="off" inputmode="numeric" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('digitoExtensionSscc')" [label]="labels.digitoExtensionSscc" for="emp-sscc" [control]="form.controls.digitoExtensionSscc" [hint]="ui.SSCC_DIGIT_HELP">
              <p-inputnumber inputId="emp-sscc" formControlName="digitoExtensionSscc" [min]="0" [max]="9" [useGrouping]="false" />
            </app-form-field>
          </div>
        </app-form-section>
        <div class="form-actions form-actions--sticky">
          <p-button type="button" [label]="common.DISCARD" severity="secondary" [outlined]="true"
            [disabled]="form.pristine || saving()" (onClick)="reset()" />
          <p-button type="submit" appRequiereDeshabilitar="configuracion.empresa.editar" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="canEdit() && form.pristine" />
        </div>
      </form>
    }
  `,
  styles: `
    .retry { display: inline-block; margin-top: 0.75rem; }
    .state { margin: 0 0 1rem; }
    .preview { margin: 0; overflow-wrap: anywhere; color: var(--p-text-muted-color); }
  `,
})
export class IdentidadTabComponent implements OnInit {
  private readonly injector = inject(Injector);
  private readonly service = inject(EmpresaService);
  private readonly session = inject(SessionService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = ADMINISTRACION_UI.COMPANY;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly labels = ADMINISTRACION_UI.COMPANY.FIELDS;
  readonly company = signal<EmpresaResponse | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly conflict = signal(false);
  readonly submitted = signal(false);

  readonly form: CompanyForm = new FormGroup({
    codigo: new FormControl('', { ...nonNull, validators: [Validators.required, Validators.maxLength(20)] }),
    razonSocial: new FormControl('', { ...nonNull, validators: [Validators.required, Validators.maxLength(250)] }),
    nombreComercial: new FormControl('', { ...nonNull, validators: [Validators.maxLength(250)] }),
    nit: new FormControl('', { ...nonNull, validators: [Validators.maxLength(20)] }),
    nrc: new FormControl('', { ...nonNull, validators: [Validators.maxLength(20)] }),
    giro: new FormControl('', { ...nonNull, validators: [Validators.maxLength(250)] }),
    direccion: new FormControl('', { ...nonNull, validators: [Validators.maxLength(400)] }),
    telefono: new FormControl('', { ...nonNull, validators: [Validators.maxLength(30)] }),
    correo: new FormControl('', { ...nonNull, validators: [Validators.email, Validators.maxLength(150)] }),
    prefijoGs1: new FormControl('', { ...nonNull, validators: [Validators.pattern(/^\s*(\d{7,11})?\s*$/)] }),
    digitoExtensionSscc: new FormControl<number | null>(0, [Validators.min(0), Validators.max(9)]),
    subdominio: new FormControl('', { ...nonNull, validators: [subdomainValidator] }),
    suspensionSoloLectura: new FormControl(false, nonNull),
  });

  private readonly document = inject(DOCUMENT);
  private readonly typedSubdomain = toSignal(this.form.controls.subdominio.valueChanges, { initialValue: '' });
  private readonly subdomainTaken = signal(false);
  readonly subdomainError = computed(() =>
    this.subdomainTaken() ? ADMINISTRACION_UI.COMPANY.SUBDOMAIN_TAKEN : this.fieldErrors.of('subdominio'));
  readonly previewUrl = computed(() => {
    const value = this.typedSubdomain().trim().toLowerCase();
    return value && !subdomainValidator(new FormControl(value))
      ? tenantUrl(value, this.document.location) : '';
  });
  readonly state = computed(() => {
    const company = this.company();
    return COMPANY_STATE[company?.estado ?? (company?.activo === false ? 'SUSPENDIDA' : 'ACTIVA')];
  });

  readonly canEdit = computed(() => this.session.can('configuracion.empresa.editar'));
  readonly canEditIdentity = computed(() => this.session.can('configuracion.identidad.editar'));
  readonly canEditSubdomain = computed(() => this.session.can('configuracion.empresa.editar_subdominio'));
  readonly canEditSuspension = computed(() => this.session.can('configuracion.empresa.editar_suspension'));

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    effect(() => {
      const enabled = this.canEditIdentity();
      for (const control of [this.form.controls.prefijoGs1, this.form.controls.digitoExtensionSscc]) {
        if (enabled) control.enable({ emitEvent: false });
        else control.disable({ emitEvent: false });
      }
    });
    effect(() => {
      const { subdominio, suspensionSoloLectura } = this.form.controls;
      if (this.canEditSubdomain()) subdominio.enable({ emitEvent: false });
      else subdominio.disable({ emitEvent: false });
      if (this.canEditSuspension()) suspensionSoloLectura.enable({ emitEvent: false });
      else suspensionSoloLectura.disable({ emitEvent: false });
    });
    this.form.controls.subdominio.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.subdomainTaken.set(false));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const id = this.session.companyId();
    if (id === undefined) {
      this.loading.set(false);
      this.loadError.set(this.ui.NO_SESSION);
      return;
    }
    this.loading.set(true);
    this.loadError.set('');
    this.service.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: company => {
        this.apply(company);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  reset(): void {
    const company = this.company();
    if (company) this.apply(company);
    this.submitted.set(false);
    this.saveError.set('');
    this.conflict.set(false);
  }

  reload(): void {
    this.conflict.set(false);
    this.saveError.set('');
    this.load();
  }

  save(): void {
    const company = this.company();
    this.submitted.set(true);
    if (!company || this.saving() || !this.canEdit()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const blank = (text: string): string | null => text.trim() || null;
    const request: EmpresaRequest = {
      codigo: value.codigo.trim(),
      razonSocial: value.razonSocial.trim(),
      nombreComercial: blank(value.nombreComercial),
      nit: blank(value.nit),
      nrc: blank(value.nrc),
      giro: blank(value.giro),
      direccion: blank(value.direccion),
      telefono: blank(value.telefono),
      correo: blank(value.correo),
      prefijoGs1: value.prefijoGs1.trim(),
      digitoExtensionSscc: value.digitoExtensionSscc,
      version: company.version,
      ...(this.canEditSubdomain() ? { subdominio: value.subdominio.trim().toLowerCase() } : {}),
      ...(this.canEditSuspension() ? { suspensionSoloLectura: value.suspensionSoloLectura } : {}),
    };
    this.saving.set(true);
    this.saveError.set('');
    this.conflict.set(false);
    this.service.update(company.id, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.apply(updated);
        this.saving.set(false);
        this.submitted.set(false);
        this.messages.add({ severity: 'success', summary: this.ui.SAVE_SUCCESS, life: 4000 });
      },
      error: error => {
        this.saving.set(false);
        if (readApiError(error).codigo === 'CFG-052') {
          this.subdomainTaken.set(true);
          focusFirstError(this.fieldInjector);
          return;
        }
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.saveError.set(adminErrorMessage(error, this.ui.SAVE_ERROR));
        this.conflict.set(error?.status === 409);
      },
    });
  }

  private apply(company: EmpresaResponse): void {
    this.company.set(company);
    this.form.reset({
      codigo: company.codigo,
      razonSocial: company.razonSocial,
      nombreComercial: company.nombreComercial ?? '',
      nit: company.nit ?? '',
      nrc: company.nrc ?? '',
      giro: company.giro ?? '',
      direccion: company.direccion ?? '',
      telefono: company.telefono ?? '',
      correo: company.correo ?? '',
      prefijoGs1: company.prefijoGs1 ?? '',
      digitoExtensionSscc: company.digitoExtensionSscc ?? 0,
      subdominio: company.subdominio ?? '',
      suspensionSoloLectura: company.suspensionSoloLectura ?? false,
    });
  }
}
