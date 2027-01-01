import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subject, catchError, debounceTime, of, startWith, switchMap } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants/administracion.constants';
import { POLITICA_UI } from '@core/constants/compras.constants';
import { PLATFORM_UI } from '@core/constants/plataforma.constants';
import type { AltaEmpresaRequest, EmpresaPlataforma, OpcionesRegionales, PerfilCompras } from '@core/models';
import { PlataformaService } from '@core/services/plataforma.service';
import { RegionalService } from '@core/services/regional.service';
import { readApiError } from '@core/utils/api-error';
import { CommandKey } from '@core/utils/command-key';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { tenantUrl } from '@core/utils/tenant-host';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { subdomainValidator } from '@shared/forms/subdomain.validator';
import { adminErrorMessage } from '../admin-errors';
import { CompanyProvisioningPanelComponent } from './company-provisioning-panel.component';

const UI = PLATFORM_UI.WIZARD;
const LAST_STEP = UI.STEPS.length - 1;
const USER_PATTERN = /^[A-Za-z0-9_.@-]+$/;
const DEFAULT_REGIONAL = { moneda: 'USD', zonaHoraria: 'America/El_Salvador', idioma: 'es', formato: 'es-SV' };
const REGIONAL_LABELS = ADMINISTRACION_UI.REGIONAL.FIELDS;
const COPY_ITEMS = ['sucursales', 'regional', 'apariencia', 'aprobaciones'] as const;
const PROFILES: readonly PerfilCompras[] = ['PYME', 'EMPRESARIAL', 'CORPORATIVO'];

const text = (max: number) => new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
const required = (max: number, value = '') =>
  new FormControl(value, { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(max)] });
const flag = (value: boolean) => new FormControl(value, { nonNullable: true });

@Component({
  selector: 'app-company-wizard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, InputTextModule, MessageModule, RadioButtonModule,
    SelectModule, TextareaModule, FormFieldComponent, CompanyProvisioningPanelComponent,
  ],
  templateUrl: './company-wizard-page.component.html',
  styleUrl: './company-wizard-page.component.scss',
})
export class CompanyWizardPageComponent {
  private readonly service = inject(PlataformaService);
  private readonly regional = inject(RegionalService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly key = new CommandKey();

  readonly ui = UI;
  readonly list = PLATFORM_UI;
  readonly profiles = PROFILES.map(value => ({ value, ...POLITICA_UI.PROFILES[value] }));
  readonly copyItems = COPY_ITEMS.map(name => ({ name, label: UI.COPY_ITEMS[name] }));

  readonly step = signal(0);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly created = signal<{ id: number; name: string } | null>(null);
  readonly optionsFailed = signal(false);
  readonly copyFailed = signal(false);
  private readonly duplicate = signal(false);
  private readonly subdomainTaken = signal(false);
  private readonly options = signal<OpcionesRegionales | null>(null);

  readonly steps = computed(() => UI.STEPS.map((name, index) => ({
    name, number: index + 1, current: index === this.step(), done: index < this.step(),
  })));
  readonly progress = computed(() => UI.STEP_OF(this.step() + 1, UI.STEPS.length, UI.STEPS[this.step()]));
  readonly isLast = computed(() => this.step() === LAST_STEP);

  readonly company = new FormGroup({
    codigo: required(20),
    razonSocial: required(250),
    nombreComercial: text(250),
    nit: text(20),
    nrc: text(20),
    giro: text(250),
    direccion: text(400),
    telefono: text(30),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(150)] }),
  });
  readonly access = new FormGroup({
    subdominio: new FormControl('', { nonNullable: true, validators: [subdomainValidator] }),
    suspensionSoloLectura: flag(false),
    origen: new FormControl<number | null>(null),
    sucursales: flag(true),
    regional: flag(true),
    apariencia: flag(true),
    aprobaciones: flag(true),
  });
  readonly admin = new FormGroup({
    crear: flag(true),
    usuario: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120), Validators.pattern(USER_PATTERN)],
    }),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(254)] }),
  });
  readonly operation = new FormGroup({
    bodegaCodigo: required(30, 'BOD-01'),
    bodegaNombre: required(200, UI.WAREHOUSE_DEFAULT),
    moneda: new FormControl(DEFAULT_REGIONAL.moneda, { nonNullable: true }),
    zonaHoraria: new FormControl(DEFAULT_REGIONAL.zonaHoraria, { nonNullable: true }),
    idioma: new FormControl(DEFAULT_REGIONAL.idioma, { nonNullable: true }),
    formato: new FormControl(DEFAULT_REGIONAL.formato, { nonNullable: true }),
    perfilCompras: new FormControl<PerfilCompras | null>(null),
    planCuentas: flag(true),
  });
  private readonly forms = [this.company, this.access, this.admin, this.operation];
  readonly fieldErrors = serverFieldErrors(this.forms);

  private readonly accessValue = toSignal(
    this.access.valueChanges.pipe(startWith(null)), { initialValue: null });
  readonly withAdmin = toSignal(this.admin.controls.crear.valueChanges, { initialValue: true });
  readonly copying = computed(() => {
    this.accessValue();
    return this.access.controls.origen.value !== null;
  });
  readonly nothingToCopy = computed(() => {
    this.accessValue();
    const value = this.access.getRawValue();
    return value.origen !== null && COPY_ITEMS.every(item => !value[item]);
  });
  readonly copiesRegional = computed(() => {
    this.accessValue();
    return this.copying() && this.access.controls.regional.value;
  });
  readonly previewUrl = computed(() => {
    this.accessValue();
    const control = this.access.controls.subdominio;
    const value = control.value.trim().toLowerCase();
    return value && control.valid ? tenantUrl(value, this.document.location) : '';
  });
  readonly codeError = computed(() => this.duplicate() ? UI.DUPLICATE : this.fieldErrors.of('codigo'));
  readonly subdomainError = computed(() =>
    this.subdomainTaken() ? UI.SUBDOMAIN_TAKEN : this.fieldErrors.of('subdominio'));

  private readonly sourceSearch = new Subject<string>();
  private readonly found = signal<readonly EmpresaPlataforma[]>([]);
  private readonly chosen = signal<EmpresaPlataforma | null>(null);
  // The chosen company stays listed while the search shows others.
  readonly sources = computed(() => {
    const chosen = this.chosen();
    const found = this.found();
    const all = chosen && !found.some(c => c.id === chosen.id) ? [chosen, ...found] : found;
    return all.map(c => ({ value: c.id, label: `${c.codigo} · ${c.razonSocial}` }));
  });

  readonly regionalFields = computed(() => {
    const options = this.options();
    if (!options) return [];
    return [
      { name: 'moneda' as const, label: REGIONAL_LABELS.moneda, options: options.monedas },
      { name: 'zonaHoraria' as const, label: REGIONAL_LABELS.zonaHoraria, options: options.zonasHorarias },
      { name: 'idioma' as const, label: REGIONAL_LABELS.idioma, options: options.idiomas },
      { name: 'formato' as const, label: REGIONAL_LABELS.formato, options: options.formatos },
    ];
  });

  readonly review = signal<readonly { label: string; value: string }[]>([]);

  constructor() {
    this.admin.controls.crear.valueChanges.pipe(takeUntilDestroyed()).subscribe(crear => {
      for (const control of [this.admin.controls.usuario, this.admin.controls.correo]) {
        crear ? control.enable() : control.disable();
      }
    });
    this.company.controls.codigo.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.duplicate.set(false));
    this.access.controls.subdominio.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.subdomainTaken.set(false));
    this.access.controls.origen.valueChanges.pipe(takeUntilDestroyed()).subscribe(id =>
      this.chosen.set(this.found().find(c => c.id === id) ?? null));
    this.sourceSearch.pipe(
      debounceTime(250),
      startWith(''),
      switchMap(texto => this.service.companies(texto, 0, 30).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(),
    ).subscribe(page => {
      this.copyFailed.set(!page);
      if (page) this.found.set(page.contenido);
    });
    this.regional.options().pipe(takeUntilDestroyed()).subscribe({
      next: options => this.options.set(options),
      error: () => this.optionsFailed.set(true),
    });
  }

  searchSource(texto: string): void {
    this.sourceSearch.next(texto.trim());
  }

  back(): void {
    this.error.set('');
    this.step.update(step => step - 1);
  }

  next(): void {
    if (this.saving()) return;
    const form = this.forms[this.step()];
    if (form?.invalid) {
      form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    if (this.step() === 1 && this.nothingToCopy()) return;
    if (this.isLast()) return this.submit();
    this.step.update(step => step + 1);
    if (this.isLast()) this.review.set(this.summary(this.request()));
  }

  cancel(): void {
    void this.router.navigateByUrl('/administracion/plataforma/empresas');
  }

  private submit(): void {
    const request = this.request();
    this.saving.set(true);
    this.error.set('');
    this.service.create(request, this.key.for(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ id }) => {
        this.saving.set(false);
        this.created.set({ id, name: request.razonSocial });
      },
      error: error => this.fail(error),
    });
  }

  // The error is shown on the step that holds the field, not at the end of the wizard.
  private fail(error: unknown): void {
    this.saving.set(false);
    const code = readApiError(error).codigo;
    if (code === 'CFG-030') {
      this.duplicate.set(true);
      this.step.set(0);
    } else if (code === 'CFG-052') {
      this.subdomainTaken.set(true);
      this.step.set(1);
    } else if (this.fieldErrors.show(error)) {
      const step = this.stepOfErrors();
      if (step >= 0) this.step.set(step);
      else this.error.set(adminErrorMessage(error, UI.ERROR, UI.ERROR));
    } else {
      this.error.set(adminErrorMessage(error, UI.ERROR, UI.ERROR));
      return;
    }
    focusFirstError(this.injector);
  }

  private stepOfErrors(): number {
    return this.forms.findIndex(form => Object.keys(form.controls).some(name => this.fieldErrors.of(name)));
  }

  private request(): AltaEmpresaRequest {
    const company = this.company.getRawValue();
    const access = this.access.getRawValue();
    const admin = this.admin.getRawValue();
    const operation = this.operation.getRawValue();
    const optional = (value: string) => value.trim() || undefined;
    const copy = access.origen === null ? undefined : {
      empresaId: access.origen,
      sucursales: access.sucursales,
      regional: access.regional,
      apariencia: access.apariencia,
      aprobaciones: access.aprobaciones,
    };
    const ownRegional = this.options() && !copy?.regional;
    return {
      codigo: company.codigo.trim(),
      razonSocial: company.razonSocial.trim(),
      nombreComercial: optional(company.nombreComercial),
      nit: optional(company.nit),
      nrc: optional(company.nrc),
      giro: optional(company.giro),
      direccion: optional(company.direccion),
      telefono: optional(company.telefono),
      correo: optional(company.correo),
      subdominio: optional(access.subdominio.toLowerCase()),
      suspensionSoloLectura: access.suspensionSoloLectura,
      aprovisionamiento: {
        administrador: admin.crear ? { usuario: admin.usuario.trim(), correo: optional(admin.correo) } : undefined,
        bodegaPrincipal: { codigo: operation.bodegaCodigo.trim(), nombre: operation.bodegaNombre.trim() },
        regional: ownRegional ? {
          moneda: operation.moneda, zonaHoraria: operation.zonaHoraria, idioma: operation.idioma, formato: operation.formato,
        } : undefined,
        planCuentas: operation.planCuentas,
        perfilCompras: operation.perfilCompras ?? undefined,
        copiarDe: copy,
      },
    };
  }

  private summary(request: AltaEmpresaRequest): { label: string; value: string }[] {
    const labels = UI.REVIEW;
    const { administrador, bodegaPrincipal, regional, perfilCompras, planCuentas, copiarDe } = request.aprovisionamiento;
    const source = this.sources().find(s => s.value === copiarDe?.empresaId)?.label;
    const copied = COPY_ITEMS.filter(item => copiarDe?.[item]).map(item => UI.COPY_ITEMS[item]).join(', ');
    return [
      { label: labels.empresa, value: `${request.codigo} · ${request.razonSocial}` },
      { label: labels.fiscal, value: request.nit ? [request.nit, request.nrc, request.giro].filter(Boolean).join(' · ') : UI.NO_FISCAL },
      { label: labels.acceso, value: request.subdominio ? tenantUrl(request.subdominio, this.document.location) : UI.NO_SUBDOMAIN },
      { label: labels.admin, value: administrador?.usuario ?? UI.NO_ADMIN },
      { label: labels.bodega, value: `${bodegaPrincipal.codigo} · ${bodegaPrincipal.nombre}` },
      {
        label: labels.regional,
        value: regional ? `${regional.moneda} · ${regional.zonaHoraria}` : copiarDe?.regional ? UI.REGIONAL_COPIED : UI.DEFAULT_REGIONAL,
      },
      { label: labels.compras, value: perfilCompras ? POLITICA_UI.PROFILES[perfilCompras].LABEL : UI.PROFILE_NONE },
      { label: labels.contabilidad, value: planCuentas ? UI.ACCOUNTS_YES : UI.ACCOUNTS_NO },
      ...(source ? [{ label: labels.copia, value: `${source}: ${copied}` }] : []),
    ];
  }
}
