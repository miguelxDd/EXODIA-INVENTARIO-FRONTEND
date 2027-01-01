import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { map, startWith } from 'rxjs';
import { COMPRAS_UI, POLITICA_UI, SEGREGACION_UI } from '@core/constants';
import {
  Exigencia, Inspeccion, ModoExigencia, ModoFraccionamiento, PerfilCompras, PoliticaCompras, PoliticaComprasRequest,
  RiesgoProveedor,
} from '@core/models';
import { CategoriaService, OrdenCompraService, SessionService } from '@core/services';
import { forbiddenText, readApiError } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { CategoriasDisponibles, ExigenciaCamposComponent, ExigenciaForm } from './exigencia-campos.component';
import { PoliticaHistorialComponent } from './politica-historial.component';
import { ReglasInspeccionComponent } from './reglas-inspeccion.component';

const SEGREGATION_RULES = [
  'solicitanteNoAdjudica', 'cotizadorNoAdjudica', 'cotizadorNoAprueba', 'aprobadorSolicitudNoAprueba',
] as const;
const PROFILES = (['PYME', 'EMPRESARIAL', 'CORPORATIVO'] as const)
  .map(value => ({ value, label: POLITICA_UI.PROFILES[value].LABEL }));
const SPLIT_MODES = (['APAGADO', 'AVISAR', 'BLOQUEAR'] as const)
  .map(value => ({ value, label: POLITICA_UI.SPLIT_MODES[value] }));
const INSPECTIONS = (['OPCIONAL', 'POR_PRODUCTO', 'POR_RIESGO', 'SIEMPRE'] as const)
  .map(value => ({ value, label: POLITICA_UI.INSPECTIONS[value] }));

const toggle = () => new FormControl(false, { nonNullable: true });

const requirement = (): ExigenciaForm => new FormGroup({
  modo: new FormControl<ModoExigencia>('NUNCA', { nonNullable: true }),
  montoDesde: new FormControl<number | null>(null, Validators.min(0)),
  categorias: new FormControl<number[]>([], { nonNullable: true }),
  departamentos: new FormControl<string[]>([], { nonNullable: true }),
  riesgos: new FormControl<RiesgoProveedor[]>([], { nonNullable: true }),
});

const number = (initial: number, ...bounds: ValidatorFn[]) =>
  new FormControl<number | null>(initial, [Validators.required, ...bounds]);

@Component({
  selector: 'app-politica-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, ConfirmationService],
  imports: [ReglasInspeccionComponent, 
    ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, InputNumberModule, MessageModule, ProgressSpinnerModule,
    SelectModule, TagModule, ToastModule, ToggleSwitchModule, FormFieldComponent, FormSectionComponent, RequiereDirective,
    ExigenciaCamposComponent, PoliticaHistorialComponent,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (loadError()) {
      <div role="alert" class="stack">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    } @else if (policy(); as p) {
      <div class="stack">
        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.PROFILE">
          <p class="muted">{{ p.perfil ? ui.PROFILE_CURRENT(ui.PROFILES[p.perfil].LABEL, p.perfilModificado) : ui.PROFILE_NONE }}</p>
          <div class="profile-row">
            <app-form-field [label]="ui.PROFILE" for="pol-perfil" [hint]="profileHelp()">
              <p-select inputId="pol-perfil" [formControl]="profile" [options]="profiles" optionLabel="label" optionValue="value"
                [placeholder]="ui.PROFILE_PLACEHOLDER" appendTo="body" />
            </app-form-field>
            <p-button [label]="ui.APPLY" icon="pi pi-bolt" severity="secondary" [outlined]="true" [disabled]="!profile.value"
              [loading]="applying()" (onClick)="confirmProfile()" />
          </div>
          <p class="muted">{{ ui.PROFILE_KEEPS }}</p>
        </app-form-section>

        <form class="stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" role="alert" /> }

          <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.ORDER">
            <div class="form-check">
              <p-toggleswitch inputId="pol-bodega" formControlName="bodegaObligatoria" />
              <div>
                <label for="pol-bodega">{{ ui.WAREHOUSE_REQUIRED }}</label>
                <small class="field-hint">{{ ui.WAREHOUSE_REQUIRED_HELP }}</small>
                @if (errors.of('bodegaObligatoria'); as message) { <small class="field-error" role="alert">{{ message }}</small> }
              </div>
            </div>
          </app-form-section>

          <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.SPLIT">
            <p class="muted">{{ ui.SPLIT_HELP }}</p>
            <div class="form-grid form-grid--3" formGroupName="fraccionamiento">
              <app-form-field [label]="ui.SPLIT_MODE" for="pol-fr-modo" [error]="errors.of('fraccionamiento.modo')">
                <p-select inputId="pol-fr-modo" formControlName="modo" [options]="splitModes" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              <app-form-field [label]="ui.DAYS" for="pol-fr-dias" [control]="form.controls.fraccionamiento.controls.dias"
                [error]="errors.of('fraccionamiento.dias')">
                <p-inputNumber inputId="pol-fr-dias" formControlName="dias" [min]="1" [max]="365" />
              </app-form-field>
              <app-form-field [label]="ui.LIMIT" for="pol-fr-limite" [control]="form.controls.fraccionamiento.controls.montoLimite"
                [error]="errors.of('fraccionamiento.montoLimite')">
                <p-inputNumber inputId="pol-fr-limite" formControlName="montoLimite" mode="currency" currency="USD" locale="en-US" [min]="0.01" />
              </app-form-field>
            </div>
          </app-form-section>

          @for (section of requirements; track section.key) {
            <app-form-section [panel]="true" [level]="2" [heading]="section.title">
              @if (pending(section.key)) { <p-tag sectionActions severity="warn" [value]="ui.NOT_ENFORCED" /> }
              <app-exigencia-campos [group]="form.controls[section.key]" [key]="section.key" [mode]="modes()[section.key]"
                [categories]="categories()" [errors]="errors" [departments]="section.departments" [risks]="section.risks" />
            </app-form-section>
          }

          <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.OFFERS">
            @if (pending('minimoOfertas')) { <p-tag sectionActions severity="warn" [value]="ui.NOT_ENFORCED" /> }
            <div formGroupName="minimoOfertas">
              <div class="form-check">
                <p-toggleswitch inputId="pol-of-activo" formControlName="activo" />
                <label for="pol-of-activo">{{ ui.OFFERS_ACTIVE }}</label>
              </div>
              <div class="form-grid form-grid--2">
                <app-form-field [label]="ui.OFFERS" for="pol-of-n" [control]="form.controls.minimoOfertas.controls.ofertas"
                  [error]="errors.of('minimoOfertas.ofertas')">
                  <p-inputNumber inputId="pol-of-n" formControlName="ofertas" [min]="2" [max]="20" />
                </app-form-field>
                <app-form-field [label]="ui.AMOUNT_FROM" for="pol-of-monto" [control]="form.controls.minimoOfertas.controls.montoDesde"
                  [error]="errors.of('minimoOfertas.montoDesde')">
                  <p-inputNumber inputId="pol-of-monto" formControlName="montoDesde" mode="currency" currency="USD" locale="en-US" [min]="0" />
                </app-form-field>
              </div>
            </div>
          </app-form-section>

          <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.INSPECTION">
            @if (pending('inspeccion')) { <p-tag sectionActions severity="warn" [value]="ui.NOT_ENFORCED" /> }
            <div class="form-grid form-grid--2">
              <app-form-field [label]="ui.INSPECTION" for="pol-inspeccion" [error]="errors.of('inspeccion')">
                <p-select inputId="pol-inspeccion" formControlName="inspeccion" [options]="inspections" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
            </div>
            <app-reglas-inspeccion />
          </app-form-section>

          <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.SEGREGATION">
            <div class="toggles" formGroupName="segregacion">
              @for (rule of segregationRules; track rule) {
                <div class="form-check">
                  <p-toggleswitch [inputId]="'seg-' + rule" [formControlName]="rule" />
                  <div>
                    <label [for]="'seg-' + rule">{{ segregationUi.RULES[rule].LABEL }}</label>
                    <small class="field-hint">{{ segregationUi.RULES[rule].HELP }}</small>
                    @if (errors.of('segregacion.' + rule); as message) { <small class="field-error" role="alert">{{ message }}</small> }
                  </div>
                </div>
              }
              @if (!session.sinSegundaFirma()) { <p class="muted">{{ segregationUi.FIXED_RULE }}</p> }
            </div>
          </app-form-section>

          <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.BUDGET">
            <p>{{ p.presupuesto.activo ? ui.BUDGET_ACTIVE : ui.BUDGET_INACTIVE }}</p>
            @if (p.presupuesto.recomendado) { <p class="muted">{{ ui.BUDGET_RECOMMENDED(p.presupuesto.recomendado) }}</p> }
            <div class="form-check">
              <p-toggleswitch inputId="pol-precompromiso" formControlName="precompromiso" />
              <div>
                <label for="pol-precompromiso">{{ ui.PRECOMMIT }}</label>
                <small class="field-hint">{{ ui.PRECOMMIT_HELP }}</small>
              </div>
            </div>
            <a *appRequiere="'presupuestos.politica.gestionar'" routerLink="/presupuestos/politica">{{ ui.BUDGET_LINK }}</a>
          </app-form-section>

          <div><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /></div>
        </form>

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTIONS.HISTORY">
          <app-politica-historial [version]="p.version" />
        </app-form-section>
      </div>
    }
  `,
  styles: `
    .stack, .toggles { display: flex; flex-direction: column; gap: 1rem; }
    .stack { max-width: 56rem; }
    .muted { margin: 0.25rem 0; color: var(--p-text-muted-color); }
    .form-check small { display: block; }
    .form-check p-toggleswitch { flex-shrink: 0; }
    .profile-row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0.75rem; }
    .profile-row app-form-field { flex: 1 1 18rem; }
    .profile-row p-button { margin-top: 1.5rem; }
  `,
})
export class PoliticaPageComponent {
  private readonly api = inject(OrdenCompraService);
  private readonly catalog = inject(CategoriaService);
  protected readonly session = inject(SessionService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = POLITICA_UI;
  readonly segregationUi = SEGREGACION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly segregationRules = SEGREGATION_RULES;
  readonly profiles = PROFILES;
  readonly splitModes = SPLIT_MODES;
  readonly inspections = INSPECTIONS;
  readonly requirements = [
    { key: 'solicitud', title: POLITICA_UI.SECTIONS.SOLICITUD, departments: true, risks: false },
    { key: 'cotizacion', title: POLITICA_UI.SECTIONS.COTIZACION, departments: true, risks: false },
    { key: 'homologacion', title: POLITICA_UI.SECTIONS.HOMOLOGACION, departments: false, risks: true },
  ] as const;

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly applying = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly policy = signal<PoliticaCompras | null>(null);
  private readonly categoryList = signal<CategoriasDisponibles>({ estado: 'loading', opciones: [] });

  readonly form = new FormGroup({
    bodegaObligatoria: toggle(),
    solicitud: requirement(),
    cotizacion: requirement(),
    homologacion: requirement(),
    minimoOfertas: new FormGroup({
      activo: toggle(),
      ofertas: number(3, Validators.min(2), Validators.max(20)),
      montoDesde: number(0, Validators.min(0)),
    }),
    fraccionamiento: new FormGroup({
      modo: new FormControl<ModoFraccionamiento>('APAGADO', { nonNullable: true }),
      dias: number(30, Validators.min(1), Validators.max(365)),
      montoLimite: number(5000, Validators.min(0.01)),
    }),
    inspeccion: new FormControl<Inspeccion>('OPCIONAL', { nonNullable: true }),
    precompromiso: toggle(),
    segregacion: new FormGroup({
      solicitanteNoAdjudica: toggle(),
      cotizadorNoAdjudica: toggle(),
      cotizadorNoAprueba: toggle(),
      aprobadorSolicitudNoAprueba: toggle(),
    }),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly profile = new FormControl<PerfilCompras | null>(null);
  private readonly chosenProfile = toSignal(this.profile.valueChanges.pipe(startWith(null)), { initialValue: null });
  readonly profileHelp = computed(() => {
    const chosen = this.chosenProfile();
    return chosen ? POLITICA_UI.PROFILES[chosen].HELP : null;
  });
  private readonly value = toSignal(this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() });
  readonly modes = computed(() => ({
    solicitud: this.value().solicitud.modo,
    cotizacion: this.value().cotizacion.modo,
    homologacion: this.value().homologacion.modo,
  }));
  // A category that was removed from Catálogo keeps its place, so saving does not drop it silently.
  readonly categories = computed<CategoriasDisponibles>(() => {
    const list = this.categoryList();
    if (list.estado !== 'ready') return list;
    const known = new Set(list.opciones.map(o => o.value));
    const value = this.value();
    const missing = [...value.solicitud.categorias, ...value.cotizacion.categorias, ...value.homologacion.categorias]
      .filter(id => !known.has(id));
    return { ...list, opciones: [...list.opciones,
      ...[...new Set(missing)].map(id => ({ value: id, label: POLITICA_UI.CATEGORY_UNKNOWN }))] };
  });

  constructor() {
    this.load();
    this.loadCategories();
  }

  pending(field: string): boolean {
    return this.policy()?.sinAplicar.includes(field) ?? false;
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.politica().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.status === 403
          ? forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    if (this.saving()) return;
    this.saveError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.api.guardarPolitica(this.toRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
      },
      error: (err: UiError) => {
        this.saving.set(false);
        this.fail(err);
      },
    });
  }

  confirmProfile(): void {
    const chosen = this.profile.value;
    if (!chosen) return;
    const { LABEL, HELP } = POLITICA_UI.PROFILES[chosen];
    this.confirm.confirm({
      header: this.ui.APPLY_HEADER(LABEL),
      message: this.ui.APPLY_CONFIRM(HELP, this.form.dirty),
      icon: 'pi pi-question-circle',
      acceptLabel: this.ui.APPLY,
      rejectLabel: this.common.CANCEL,
      accept: () => this.apply(chosen),
    });
  }

  private apply(chosen: PerfilCompras): void {
    this.applying.set(true);
    this.saveError.set(null);
    this.api.aplicarPerfil(chosen, this.policy()!.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.fill(saved);
        this.applying.set(false);
        this.profile.reset();
        this.toast.add({ severity: 'success', summary: this.ui.APPLIED });
      },
      error: (err: UiError) => {
        this.applying.set(false);
        this.fail(err);
      },
    });
  }

  private fail(err: UiError): void {
    if (err.status === 409 && readApiError(err).codigo === 'COM-POL-001') {
      this.saveError.set(this.ui.CONFLICT);
      this.load();
    } else if (!this.errors.show(err)) {
      this.saveError.set(err.status === 403
        ? forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.SAVE_ERROR);
    }
  }

  private fill(saved: PoliticaCompras): void {
    this.policy.set(saved);
    const requirementValue = (e: Exigencia) => ({ ...e, montoDesde: e.montoDesde ?? null });
    this.form.reset({
      bodegaObligatoria: saved.bodegaObligatoria,
      solicitud: requirementValue(saved.solicitud),
      cotizacion: requirementValue(saved.cotizacion),
      homologacion: requirementValue(saved.homologacion),
      minimoOfertas: saved.minimoOfertas,
      fraccionamiento: saved.fraccionamiento,
      inspeccion: saved.inspeccion,
      precompromiso: saved.precompromiso ?? false,
      segregacion: saved.segregacion,
    });
  }

  // Only what the server accepts: it rejects any field it does not know.
  private toRequest(): PoliticaComprasRequest {
    const v = this.form.getRawValue();
    const { solicitanteNoAdjudica, cotizadorNoAdjudica, cotizadorNoAprueba, aprobadorSolicitudNoAprueba } = v.segregacion;
    return {
      version: this.policy()!.version,
      bodegaObligatoria: v.bodegaObligatoria,
      solicitud: v.solicitud,
      cotizacion: v.cotizacion,
      minimoOfertas: {
        activo: v.minimoOfertas.activo, ofertas: v.minimoOfertas.ofertas!, montoDesde: v.minimoOfertas.montoDesde!,
      },
      fraccionamiento: {
        modo: v.fraccionamiento.modo, dias: v.fraccionamiento.dias!, montoLimite: v.fraccionamiento.montoLimite!,
      },
      homologacion: v.homologacion,
      inspeccion: v.inspeccion,
      precompromiso: v.precompromiso,
      segregacion: { solicitanteNoAdjudica, cotizadorNoAdjudica, cotizadorNoAprueba, aprobadorSolicitudNoAprueba },
    };
  }

  private loadCategories(): void {
    if (!this.session.can('catalogo.categoria.consultar')) {
      this.categoryList.set({ estado: 'forbidden', opciones: [] });
      return;
    }
    this.catalog.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.categoryList.set({
        estado: 'ready',
        opciones: list.filter(c => c.activo).map(c => ({ value: c.id, label: c.ruta })),
      }),
      error: () => this.categoryList.set({ estado: 'error', opciones: [] }),
    });
  }
}
