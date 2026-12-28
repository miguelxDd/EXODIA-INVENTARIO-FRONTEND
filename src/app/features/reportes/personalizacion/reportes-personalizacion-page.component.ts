import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, catchError, distinctUntilChanged, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import {
  ORIENTACION_OPTIONS, REPORTES_UI, REPORTE_COLUMNA_OBLIGATORIA_MOTIVO, REPORTE_DATOS_EMPRESA_OBLIGATORIOS_MOTIVO,
  REPORTE_NO_PERSONALIZABLE_MOTIVO, TAMANO_PAGINA_OPTIONS,
} from '@core/constants';
import type {
  CampoPlantilla, PlantillaReporte, PlantillaReporteResuelta, ReporteDefinicion,
} from '@core/models';
import { BrandingService, ReporteService, SessionService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { UiError, loadErrorMessage } from '../reportes-utils';
import { ColumnMove, ColumnVisibility, PlantillaColumnasComponent } from './plantilla-columnas.component';
import { PlantillaEstiloComponent, StyleChange } from './plantilla-estilo.component';
import { PlantillaOrigenComponent } from './plantilla-origen.component';
import {
  TEMPLATE_LIMITS, changedFields, columnRows, columnStates, fieldViews, fillTemplateForm, inheritance, keepEdits,
  moveColumn, ownTemplateRequest, setColumnVisible, signatureForm, templateForm, toTemplateRequest,
} from './plantilla-reporte.form';
import { PlantillaSeccionComponent } from './plantilla-seccion.component';
import { PlantillaVistaPreviaComponent, PreviewLoader } from './plantilla-vista-previa.component';
import type { LeaveAware } from './unsaved-template.guard';

type MobileTab = 'edit' | 'preview';

/** A switch the report requires stays drawn as on: PrimeNG paints every disabled switch as off. */
const LOCKED_ON_SWITCH = {
  disabled: { background: '{primary.color}' },
  handle: { disabled: { background: '{primary.contrast.color}' } },
};
type TextField = 'titulo' | 'mensajeEncabezado' | 'mensajePie';
type ChoiceField = 'mostrarLogo' | 'mostrarDatosEmpresa' | 'mostrarFechaGeneracion' | 'numerarPaginas' | 'tamanoPagina'
  | 'orientacion' | 'mostrarResumen' | StyleChange['field'];

const SECTION_FIELDS = {
  style: ['estiloEncabezado', 'densidad', 'colorAcento', 'marcaAgua'],
  header: ['titulo', 'mensajeEncabezado', 'mensajePie', 'mostrarLogo', 'mostrarDatosEmpresa', 'mostrarFechaGeneracion',
    'numerarPaginas'],
  page: ['tamanoPagina', 'orientacion'],
  columns: ['columnas'],
  summary: ['mostrarResumen'],
  signatures: ['firmas'],
} satisfies Record<string, CampoPlantilla[]>;

const COMPANY = '';

interface ScopeOption {
  value: string;
  label: string;
  disabled: boolean;
  reason: string | null;
}

@Component({
  selector: 'app-reportes-personalizacion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, ConfirmationService],
  imports: [
    FormsModule, ReactiveFormsModule, ButtonModule, ConfirmDialogModule, InputTextModule, MessageModule, ProgressBarModule,
    ProgressSpinnerModule, SelectModule, SelectButtonModule, TextareaModule, ToastModule, ToggleSwitchModule,
    FormFieldComponent, PlantillaColumnasComponent, PlantillaEstiloComponent, PlantillaOrigenComponent,
    PlantillaSeccionComponent, PlantillaVistaPreviaComponent,
  ],
  host: { '(window:beforeunload)': 'warnUnload($event)' },
  templateUrl: './reportes-personalizacion-page.component.html',
  styleUrl: './reportes-personalizacion-page.component.scss',
})
export class ReportesPersonalizacionPageComponent implements LeaveAware {
  private readonly service = inject(ReporteService);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  // Without access to Configuración the brand color is just unknown here; the server still applies it.
  protected readonly brandColor = toSignal(inject(BrandingService).current().pipe(
    map(brand => brand.colorPrimario), catchError(() => of(null))), { initialValue: null });
  protected readonly companyName = this.session.companyName;

  protected readonly ui = REPORTES_UI.TEMPLATES;
  protected readonly lockedOnSwitch = LOCKED_ON_SWITCH;
  protected readonly common = REPORTES_UI.COMMON;
  protected readonly fields = REPORTES_UI.TEMPLATES.FIELDS;
  protected readonly limits = TEMPLATE_LIMITS;
  protected readonly sizeOptions = TAMANO_PAGINA_OPTIONS.map(o => ({ ...o, icon: `page-icon page-icon--${o.value.toLowerCase()}` }));
  protected readonly orientationOptions = ORIENTACION_OPTIONS.map(o => ({ ...o, icon: `page-icon page-icon--${o.value.toLowerCase()}` }));
  protected readonly headerFlags = [
    { field: 'mostrarLogo', id: 'tpl-logo', label: this.fields.LOGO, hint: null },
    { field: 'mostrarDatosEmpresa', id: 'tpl-company', label: this.fields.COMPANY_DATA, hint: this.fields.COMPANY_DATA_HINT },
  ] as const;
  protected readonly headerSwitches = computed(() => {
    const lock = REPORTE_DATOS_EMPRESA_OBLIGATORIOS_MOTIVO[this.scopeCode() ?? ''] ?? null;
    return this.headerFlags.map(flag => ({ ...flag, lock: flag.field === 'mostrarDatosEmpresa' ? lock : null }));
  });
  protected readonly pageFlags = [
    { field: 'mostrarFechaGeneracion', id: 'tpl-generated', label: this.fields.GENERATED_AT, hint: null },
    { field: 'numerarPaginas', id: 'tpl-numbers', label: this.fields.PAGE_NUMBERS, hint: null },
  ] as const;
  protected readonly tabs = [
    { value: 'edit' as MobileTab, label: this.ui.TAB_EDIT },
    { value: 'preview' as MobileTab, label: this.ui.TAB_PREVIEW },
  ];

  protected readonly form = templateForm();
  private readonly value = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() });
  protected readonly server = serverFieldErrors([this.form]);

  protected readonly reports = signal<ReporteDefinicion[]>([]);
  private readonly company = signal<PlantillaReporteResuelta | null>(null);
  protected readonly scope = signal<PlantillaReporteResuelta | null>(null);
  protected readonly scopeCode = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly unavailable = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly conflict = signal(false);
  protected readonly reloading = signal(false);
  protected readonly mobileTab = signal<MobileTab>('edit');
  private readonly accentTouched = signal(false);

  protected readonly ready = computed(() => this.company() !== null);
  protected readonly isReport = computed(() => this.scopeCode() !== null);
  protected readonly selectedScope = linkedSignal(() => this.scopeCode() ?? COMPANY);
  protected readonly scopeOptions = computed<ScopeOption[]>(() => [
    { value: COMPANY, label: this.ui.SCOPE_COMPANY, disabled: false, reason: null },
    ...this.reports().map(r => {
      const reason = r.personalizable ? null : REPORTE_NO_PERSONALIZABLE_MOTIVO[r.codigo] ?? this.ui.SCOPE_NOT_CUSTOMIZABLE;
      return { value: r.codigo, label: r.nombre, disabled: !r.personalizable, reason };
    }),
  ]);
  protected readonly scopeLabel = computed(() =>
    this.scopeOptions().find(o => o.value === (this.scopeCode() ?? COMPANY))?.label ?? this.ui.SCOPE_COMPANY);

  private readonly inherited = computed(() => {
    const scope = this.scope();
    return scope ? inheritance(scope, this.company()) : null;
  });
  private readonly body = computed(() => toTemplateRequest(this.value(), this.scopeCode(), null));
  protected readonly views = computed(() => {
    const inherited = this.inherited();
    return inherited ? fieldViews(this.body(), inherited) : null;
  });
  protected readonly placeholders = computed(() => {
    const inherited = this.inherited();
    const text = (field: TextField) => inherited?.[field].value ?? this.ui.NO_MESSAGE;
    return { titulo: inherited?.titulo.value ?? '', mensajeEncabezado: text('mensajeEncabezado'), mensajePie: text('mensajePie') };
  });
  protected readonly lengths = computed(() => {
    const value = this.value();
    return { titulo: value.titulo.length, mensajeEncabezado: value.mensajeEncabezado.length, mensajePie: value.mensajePie.length };
  });

  private readonly available = computed(() => this.scope()?.columnasDisponibles ?? []);
  private readonly columnState = computed(() =>
    this.value().columnas ?? columnStates(this.available(), this.inherited()?.columnas.value ?? null));
  protected readonly columns = computed(() => columnRows(this.available(), this.columnState()));
  protected readonly columnReason = computed(() =>
    REPORTE_COLUMNA_OBLIGATORIA_MOTIVO[this.scopeCode() ?? ''] ?? this.ui.COLUMN_REQUIRED_DEFAULT);
  protected readonly columnsError = computed(() => {
    this.value();
    return this.form.controls.columnas.hasError('noVisibleColumn') ? this.ui.COLUMNS_NONE_VISIBLE : null;
  });

  protected readonly signatures = computed(() => {
    this.value();
    return this.form.controls.firmas.controls.map((group, i) => ({
      group,
      index: i,
      heading: this.ui.SIGNATURE(i + 1),
      headingId: `tpl-signature-${i}`,
      removeLabel: this.ui.SIGNATURE_REMOVE(i + 1),
      cargoId: `tpl-signature-${i}-cargo`,
      nombreId: `tpl-signature-${i}-nombre`,
    }));
  });
  protected readonly inheritedSignatures = computed(() => (this.inherited()?.firmas.value ?? []).map((f, i) => ({
    key: i, cargo: f.cargo, nombre: f.nombre || this.ui.SIGNATURE_NO_NAME,
  })));
  protected readonly canAddSignature = computed(() => this.value().firmas.length < TEMPLATE_LIMITS.firmas);

  protected readonly canResetAll = computed(() => this.scope()?.propia != null);
  private readonly baseline = computed(() => {
    const scope = this.scope();
    return scope ? ownTemplateRequest(scope.propia, scope.columnasDisponibles, this.scopeCode()) : null;
  });
  protected readonly changes = computed(() => {
    const baseline = this.baseline();
    if (!baseline) return 0;
    const changed = changedFields(this.body(), baseline);
    // A signature still without position is not sent, but it is something typed that would be lost.
    const pending = this.value().firmas.length !== (this.scope()?.propia?.firmas?.length ?? 0);
    return changed.length + (pending && !changed.includes('firmas') ? 1 : 0);
  });
  protected readonly dirty = computed(() => this.changes() > 0);
  protected readonly status = computed(() => this.dirty() ? this.ui.DIRTY(this.changes()) : this.ui.CLEAN);
  protected readonly canSave = computed(() =>
    !this.loading() && !this.loadError() && !this.conflict() && this.scope() !== null && this.dirty());
  protected readonly ownCounts = computed(() => {
    const views = this.views();
    const count = (fields: readonly CampoPlantilla[]) => views ? fields.filter(f => views[f].own).length : 0;
    return Object.fromEntries(Object.entries(SECTION_FIELDS).map(([key, fields]) => [key, count(fields)])) as
      Record<keyof typeof SECTION_FIELDS, number>;
  });
  protected readonly accentError = computed(() => {
    const color = this.value().colorAcento;
    const show = this.accentTouched() || (color?.length ?? 0) >= 7;
    return this.form.controls.colorAcento.invalid && show ? this.ui.STYLE.ACCENT_INVALID : this.server.of('colorAcento');
  });
  protected readonly previewBlocked = computed(() => {
    this.value();
    const { titulo, mensajeEncabezado, mensajePie, colorAcento, columnas } = this.form.controls;
    return [titulo, mensajeEncabezado, mensajePie, colorAcento, columnas].some(control => control.invalid);
  });
  protected readonly previewRequest = computed(() => {
    const ready = this.scope() !== null && !this.loading() && !this.loadError() && !this.previewBlocked();
    return ready ? this.body() : null;
  });
  protected readonly previewFile = computed(() => `vista-previa-${this.scopeCode() ?? 'empresa'}`);
  protected readonly previewLoader: PreviewLoader = (request, format) => this.service.vistaPrevia(request, format);

  private requested: string | null = null;
  private loadSubscription?: Subscription;

  constructor() {
    this.route.queryParamMap
      .pipe(map(params => params.get('reporte') || null), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(code => this.open(code));
  }

  protected retry(): void {
    this.open(this.requested, !this.ready());
  }

  protected selectScope(value: string): void {
    this.selectedScope.set(value);
    const code = value || null;
    if (code === this.scopeCode()) return;
    const go = () => void this.router.navigate([], { relativeTo: this.route, queryParams: { reporte: code }, replaceUrl: true });
    if (!this.dirty()) {
      go();
      return;
    }
    this.confirmation.confirm({
      header: this.ui.DISCARD_HEADER, message: this.ui.DISCARD_CONFIRM, icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CONTINUE, rejectLabel: this.ui.CANCEL,
      acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
      accept: go,
      reject: () => this.selectedScope.set(this.scopeCode() ?? COMPANY),
    });
  }

  protected setChoice<K extends ChoiceField>(field: K, value: PlantillaReporte[K]): void {
    (this.form.controls[field] as FormControl<PlantillaReporte[K]>).setValue(value);
  }

  protected setStyle({ field, value }: StyleChange): void {
    this.setChoice(field, value);
  }

  protected resetField(field: CampoPlantilla): void {
    if (field === 'firmas') this.form.controls.firmas.clear();
    else if (field === 'titulo' || field === 'mensajeEncabezado' || field === 'mensajePie') this.form.controls[field].setValue('');
    else this.form.controls[field].setValue(null);
  }

  protected moveColumn({ from, to }: ColumnMove): void {
    this.form.controls.columnas.setValue(moveColumn(this.columnState(), from, to));
  }

  protected setColumnVisible({ codigo, visible }: ColumnVisibility): void {
    this.form.controls.columnas.setValue(setColumnVisible(this.columnState(), this.available(), codigo, visible));
  }

  protected addSignature(): void {
    if (!this.canAddSignature()) return;
    const signatures = this.form.controls.firmas;
    signatures.push(signatureForm());
    focusFieldAfterRender(this.injector, `tpl-signature-${signatures.length - 1}-cargo`);
  }

  protected editInheritedSignatures(): void {
    for (const signature of this.inherited()?.firmas.value ?? []) this.form.controls.firmas.push(signatureForm(signature));
    focusFieldAfterRender(this.injector, 'tpl-signature-0-cargo');
  }

  protected removeSignature(index: number): void {
    this.form.controls.firmas.removeAt(index);
  }

  protected touchAccent(): void {
    this.accentTouched.set(true);
  }

  protected discard(): void {
    const scope = this.scope();
    if (!scope) return;
    fillTemplateForm(this.form, scope.propia, scope.columnasDisponibles);
    this.accentTouched.set(false);
    this.saveError.set('');
    this.conflict.set(false);
  }

  canLeave(): boolean | Promise<boolean> {
    // An expired session must still be able to reach the login screen.
    if (!this.dirty() || !this.session.sessionKey()) return true;
    return new Promise(resolve => this.confirmation.confirm({
      header: this.ui.DISCARD_HEADER, message: this.ui.LEAVE_CONFIRM, icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.LEAVE, rejectLabel: this.ui.CANCEL,
      acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => resolve(true),
      reject: () => resolve(false),
    }));
  }

  protected warnUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }

  protected save(): void {
    const scope = this.scope();
    if (!scope || this.saving() || !this.canSave()) return;
    if (this.form.invalid) {
      this.showErrors();
      return;
    }
    const code = this.scopeCode();
    const version = scope.version;
    this.saving.set(true);
    this.saveError.set('');
    this.conflict.set(false);
    this.service.guardarPlantilla(toTemplateRequest(this.form.getRawValue(), code, version))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.saving.set(false);
          if (code === null) this.company.set(saved);
          this.apply(code, saved);
          this.messages.add({ severity: 'success', summary: this.ui.SAVED });
        },
        error: (err: UiError) => {
          this.saving.set(false);
          if (err.status === 409) this.conflict.set(true);
          else if (this.server.show(err)) this.showErrors();
          else this.saveError.set(loadErrorMessage(err, this.ui.SAVE_ERROR));
        },
      });
  }

  /** Takes the current version and inheritance without touching what the user typed. */
  protected reloadKeepingEdits(): void {
    const code = this.scopeCode();
    this.reloading.set(true);
    this.service.plantilla(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: fresh => {
        const loaded = this.scope();
        const kept = keepEdits(
          toTemplateRequest(this.form.getRawValue(), code, null),
          ownTemplateRequest(loaded?.propia ?? null, loaded?.columnasDisponibles ?? [], code),
          ownTemplateRequest(fresh.propia, fresh.columnasDisponibles, code),
        );
        this.reloading.set(false);
        this.scope.set(fresh);
        if (code === null) this.company.set(fresh);
        fillTemplateForm(this.form, kept, fresh.columnasDisponibles);
            this.conflict.set(false);
        this.messages.add({ severity: 'info', summary: this.ui.CONFLICT_RELOADED });
      },
      error: (err: UiError) => {
        this.reloading.set(false);
        this.saveError.set(loadErrorMessage(err, this.ui.LOAD_ERROR));
      },
    });
  }

  protected resetAll(): void {
    this.confirmation.confirm({
      header: this.ui.RESET_ALL_HEADER, message: this.ui.RESET_ALL_CONFIRM(this.scopeLabel()), icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.RESET_ALL, rejectLabel: this.ui.CANCEL,
      acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.removeTemplate(),
    });
  }

  private removeTemplate(): void {
    const code = this.scopeCode();
    const scope = this.scope();
    this.saving.set(true);
    this.saveError.set('');
    this.service.restablecerPlantilla(code, scope?.version ?? null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: this.ui.RESET_ALL_DONE });
        this.open(code, code === null);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (err.status === 409) this.conflict.set(true);
        else this.saveError.set(loadErrorMessage(err, this.ui.RESET_ALL_ERROR));
      },
    });
  }

  private showErrors(): void {
    this.form.markAllAsTouched();
    this.mobileTab.set('edit');
    focusFirstError(this.injector);
  }

  /** Loads the scope; the catalog and the company scope are loaded once and reused as the parent. */
  private open(code: string | null, reloadBase = false): void {
    this.requested = code;
    this.loadSubscription?.unsubscribe();
    this.loading.set(true);
    this.loadError.set('');
    this.unavailable.set('');
    this.saveError.set('');
    this.conflict.set(false);
    const company = this.company();
    const base = company && !reloadBase
      ? of({ reports: this.reports(), company })
      : forkJoin({ reports: this.service.catalogo(), company: this.service.plantilla(null) });
    this.loadSubscription = base.pipe(
      tap(loaded => {
        this.reports.set(loaded.reports);
        this.company.set(loaded.company);
      }),
      switchMap(loaded => {
        const blocked = code ? this.blockedReason(code, loaded.reports) : null;
        if (blocked) this.unavailable.set(blocked);
        return code && !blocked
          ? this.service.plantilla(code).pipe(map(scope => ({ code: code as string | null, scope })))
          : of({ code: null, scope: loaded.company });
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ code: loaded, scope }) => this.apply(loaded, scope),
      error: (err: UiError) => {
        this.loading.set(false);
        this.loadError.set(loadErrorMessage(err, this.ui.LOAD_ERROR));
      },
    });
  }

  private apply(code: string | null, scope: PlantillaReporteResuelta): void {
    if (code && !scope.personalizable) {
      this.unavailable.set(this.ui.SCOPE_UNAVAILABLE(this.reportName(code), this.ui.SCOPE_NOT_CUSTOMIZABLE));
      this.apply(null, this.company()!);
      return;
    }
    this.scopeCode.set(code);
    this.scope.set(scope);
    fillTemplateForm(this.form, scope.propia, scope.columnasDisponibles);
    this.accentTouched.set(false);
    this.loading.set(false);
  }

  private blockedReason(code: string, reports: readonly ReporteDefinicion[]): string | null {
    const report = reports.find(r => r.codigo === code);
    if (!report || report.personalizable) return null;
    return this.ui.SCOPE_UNAVAILABLE(report.nombre, REPORTE_NO_PERSONALIZABLE_MOTIVO[code] ?? this.ui.SCOPE_NOT_CUSTOMIZABLE);
  }

  private reportName(code: string): string {
    return this.reports().find(r => r.codigo === code)?.nombre ?? code;
  }
}
