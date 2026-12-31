import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { Magnitud, UnidadEstandarResponse, UnidadRequest, UnidadResponse, UnidadesMh } from '@core/models';
import { CatalogoMhService, SessionService, UnidadService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UnitConverterComponent } from './unit-converter.component';
import { unitUses } from './unidad-uso';
import { forbiddenText, serverMessage } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type ApiError = HttpErrorResponse & { userMessage?: string };
type Origin = 'standard' | 'own';

interface UnitRow extends UnidadResponse {
  abbreviation: string;
  magnitudeLabel: string;
  equivalence: string;
  mhLabel: string;
}

const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,19}$/;
const FACTOR_PATTERN = /^(?=.*[1-9])\d{1,12}(\.\d{1,12})?$/;
const MAGNITUDES: Magnitud[] = ['CONTEO', 'MASA', 'VOLUMEN', 'LONGITUD', 'AREA', 'OTRA'];

@Component({
  selector: 'app-catalogo-unidades-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [
    ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputTextModule, MessageModule, SelectModule,
    SelectButtonModule, TableModule, TagModule, ToastModule, TooltipModule, FormFieldComponent, UnitConverterComponent,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      @if (canWrite()) {
        <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="openCreate()" />
      }
    </div>

    @if (!canWrite()) {
      <p-message class="note" severity="info" [text]="common.READ_ONLY_NOTE" />
    }

    <app-unit-converter [units]="activeUnits()" />

    <section class="surface-panel">
      <div class="page-toolbar">
        <input pInputText type="search" class="search-input" [formControl]="search"
          [placeholder]="ui.SEARCH_PLACEHOLDER" [attr.aria-label]="common.SEARCH" />
        <p-select class="magnitude-filter" [formControl]="magnitude" [options]="magnitudeOptions" optionLabel="label"
          optionValue="value" [showClear]="true" [placeholder]="ui.MAGNITUDE_FILTER" [ariaLabel]="ui.MAGNITUDE_LABEL" />
        <p-selectButton [formControl]="status" [options]="statusOptions" optionLabel="label" optionValue="value"
          [allowEmpty]="false" [ariaLabel]="ui.STATUS_LABEL" />
      </div>

      @if (loadError()) {
        <p-message severity="error" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      } @else {
        <p-table [value]="rows()" [loading]="loading()" [rowHover]="true" [paginator]="rows().length > pageSize"
          [rows]="pageSize" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.COLUMNS.CODE }}</th>
              <th>{{ ui.COLUMNS.NAME }}</th>
              <th class="wide-only">{{ ui.COLUMNS.MAGNITUDE }}</th>
              <th class="wide-only">{{ ui.COLUMNS.EQUIVALENCE }}</th>
              <th class="wide-only secondary-col">{{ ui.COLUMNS.DECIMALS }}</th>
              <th class="wide-only">{{ ui.COLUMNS.MH }}</th>
              <th class="wide-only secondary-col">{{ ui.COLUMNS.TYPE }}</th>
              <th pFrozenColumn alignFrozen="right" [frozen]="canWrite()"><span class="sr-only">{{ common.ACTIONS }}</span></th>
            </tr>
          </ng-template>
          <ng-template #body let-u>
            <tr>
              <td><code>{{ u.codigo }}</code></td>
              <td class="name">{{ u.nombre }} @if (u.abbreviation) { <span class="muted">({{ u.abbreviation }})</span> }
                <small class="narrow-only muted">{{ u.equivalence }}</small>
              </td>
              <td class="wide-only">{{ u.magnitudeLabel }}</td>
              <td class="nowrap wide-only">{{ u.equivalence }}</td>
              <td class="wide-only secondary-col">{{ u.decimales }}</td>
              <td class="wide-only">{{ u.mhLabel }}</td>
              <td class="wide-only secondary-col"><p-tag [value]="u.estandar ? ui.STANDARD : ui.OWN" [severity]="u.estandar ? 'info' : 'secondary'" /></td>
              <td pFrozenColumn alignFrozen="right" [frozen]="canWrite()">
                @if (canWrite()) {
                  <div class="action-buttons">
                    @if (!u.estandar) {
                      <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                        [pTooltip]="common.EDIT" [ariaLabel]="common.EDIT + ' ' + u.nombre" (onClick)="openEdit(u)" />
                    }
                    <p-button [icon]="u.activo ? 'pi pi-ban' : 'pi pi-replay'" [text]="true" [rounded]="true"
                      [severity]="u.activo ? 'danger' : 'success'" [pTooltip]="u.activo ? common.DEACTIVATE : common.REACTIVATE"
                      [ariaLabel]="(u.activo ? common.DEACTIVATE : common.REACTIVATE) + ' ' + u.nombre" (onClick)="confirmToggle(u)" />
                  </div>
                }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage>
            <tr><td colspan="8" class="empty-msg">
              <strong>{{ ui.EMPTY }}</strong><br />
              @if (canImport()) {
                <span>{{ ui.EMPTY_COMPANY }}</span><br />
                <p-button [label]="ui.IMPORT" icon="pi pi-download" severity="secondary" [loading]="importing()" (onClick)="importUnits()" />
              } @else {
                <span>{{ ui.EMPTY_HINT }}</span>
              }
            </td></tr>
          </ng-template>
        </p-table>
      }
    </section>

    <p-dialog [header]="editing() ? ui.EDIT_TITLE : ui.NEW_TITLE" [visible]="dialogVisible()" (visibleChange)="dialogVisible.set($event)"
      [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" /> }
        @if (saveUses().length) { <ul class="uses">@for (use of saveUses(); track use) { <li>{{ use }}</li> }</ul> }

        @if (!editing()) {
          <p-selectButton class="origin" [formControl]="origin" [options]="originOptions" optionLabel="label" optionValue="value"
            [allowEmpty]="false" [ariaLabel]="ui.ORIGIN_LABEL" />
        }

        <div class="form-grid">
          @if (isStandard()) {
            <app-form-field class="span-full" [label]="ui.TEMPLATE" for="unit-template" [control]="form.controls.estandar"
              [hint]="templateHint()" [error]="fieldErrors.of('estandar') ?? (templatesError() ? ui.TEMPLATES_ERROR : null)">
              <p-select inputId="unit-template" formControlName="estandar" [options]="templateOptions()" optionLabel="label"
                optionValue="value" [filter]="true" [placeholder]="ui.TEMPLATE_PLACEHOLDER" [emptyMessage]="ui.TEMPLATE_EMPTY"
                appendTo="body" />
            </app-form-field>
          }
          <app-form-field [error]="fieldErrors.of('codigo')" [label]="ui.FIELDS.CODE" for="unit-code" [control]="form.controls.codigo" [hint]="ui.CODE_HINT"
            [messages]="{ pattern: ui.CODE_PATTERN }">
            <input id="unit-code" pInputText formControlName="codigo" maxlength="20" autocomplete="off" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('nombre')" [label]="ui.FIELDS.NAME" for="unit-name" [control]="form.controls.nombre">
            <input id="unit-name" pInputText formControlName="nombre" maxlength="100" autocomplete="off" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('abreviatura')" [label]="ui.FIELDS.ABBREVIATION" for="unit-abbr" [control]="form.controls.abreviatura">
            <input id="unit-abbr" pInputText formControlName="abreviatura" maxlength="10" autocomplete="off" />
          </app-form-field>
          @if (!isStandard()) {
            <app-form-field [error]="fieldErrors.of('magnitud')" [label]="ui.FIELDS.MAGNITUDE" for="unit-magnitude" [control]="form.controls.magnitud">
              <p-select inputId="unit-magnitude" formControlName="magnitud" [options]="magnitudeOptions" optionLabel="label"
                optionValue="value" appendTo="body" />
            </app-form-field>
            @if (reference(); as ref) {
              <app-form-field [error]="fieldErrors.of('factorReferencia')" [label]="ui.FACTOR_LABEL(ref)" for="unit-factor" [control]="form.controls.factorReferencia"
                [hint]="ui.FACTOR_HINT" [messages]="{ pattern: ui.FACTOR_ERROR }">
                <input id="unit-factor" pInputText formControlName="factorReferencia" inputmode="decimal" maxlength="25" autocomplete="off" />
              </app-form-field>
            }
            <app-form-field [error]="fieldErrors.of('decimales')" [label]="ui.FIELDS.DECIMALS" for="unit-decimals" [control]="form.controls.decimales" [hint]="ui.DECIMALS_HINT">
              <p-select inputId="unit-decimals" formControlName="decimales" [options]="decimalOptions" appendTo="body" />
            </app-form-field>
          }
          <app-form-field [label]="ui.FIELDS.MH" for="unit-mh" [hint]="ui.MH_HINT" [error]="fieldErrors.of('codigoMh') ?? (mhError() ? ui.MH_ERROR : null)">
            <p-select inputId="unit-mh" formControlName="codigoMh" [options]="mhOptions()" optionLabel="label" optionValue="value"
              [filter]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
        </div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ common.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogVisible.set(false)" />
        <p-button [label]="editing() ? common.SAVE : common.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>

    <p-dialog [header]="ui.IN_USE_TITLE" [visible]="!!inUse()" (visibleChange)="inUse.set(null)" [modal]="true"
      [draggable]="false" styleClass="dialog-sm">
      @if (inUse(); as info) {
        <p><strong>{{ info.unit }}</strong>. {{ ui.IN_USE_HINT }}</p>
        <ul class="uses">@for (use of info.uses; track use) { <li>{{ use }}</li> }</ul>
      }
      <ng-template #footer>
        <p-button [label]="ui.CLOSE" severity="secondary" (onClick)="inUse.set(null)" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .note, app-unit-converter { display: block; margin-bottom: 1rem; }
    .search-input { width: min(20rem, 100%); }
    .magnitude-filter { min-width: min(14rem, 100%); }
    .origin { display: block; margin-bottom: 1rem; }
    .muted { color: var(--p-text-muted-color); }
    .name { min-width: 10rem; }
    .nowrap { white-space: nowrap; }
    .narrow-only { display: none; }
    @media (max-width: 640px) {
      .narrow-only { display: block; }
      .wide-only { display: none; }
    }
    @media (max-width: 900px) { .secondary-col { display: none; } }
    .uses { margin: 0 0 1rem; padding-left: 1.25rem; }
  `,
})
export class UnidadesPageComponent {
  private readonly units = inject(UnidadService);
  private readonly mhService = inject(CatalogoMhService);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = CATALOGO_UI.UNITS;
  readonly common = CATALOGO_UI.COMMON;
  readonly pageSize = 25;
  readonly decimalOptions = [0, 1, 2, 3, 4, 5, 6];
  readonly magnitudeOptions = MAGNITUDES.map(value => ({ value, label: CATALOGO_UI.UNITS.MAGNITUDES[value] }));
  readonly statusOptions = [
    { value: true, label: CATALOGO_UI.UNITS.STATUS_ACTIVE },
    { value: false, label: CATALOGO_UI.UNITS.STATUS_INACTIVE },
  ];
  readonly originOptions = [
    { value: 'standard' as Origin, label: CATALOGO_UI.UNITS.ORIGIN_STANDARD },
    { value: 'own' as Origin, label: CATALOGO_UI.UNITS.ORIGIN_OWN },
  ];

  readonly canWrite = computed(() => this.session.can('catalogo.unidad.gestionar'));
  readonly items = signal<UnidadResponse[]>([]);
  readonly activeUnits = signal<UnidadResponse[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly importing = signal(false);
  readonly dialogVisible = signal(false);
  readonly editing = signal<UnidadResponse | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly saveUses = signal<string[]>([]);
  readonly inUse = signal<{ unit: string; uses: string[] } | null>(null);
  readonly templates = signal<UnidadEstandarResponse[]>([]);
  readonly templatesError = signal(false);
  private readonly mh = signal<UnidadesMh | null>(null);
  readonly mhError = signal(false);

  readonly search = new FormControl('', { nonNullable: true });
  readonly magnitude = new FormControl<Magnitud | null>(null);
  readonly status = new FormControl(true, { nonNullable: true });
  readonly origin = new FormControl<Origin>('standard', { nonNullable: true });
  readonly form = new FormGroup({
    estandar: new FormControl<string | null>(null),
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(CODE_PATTERN)] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    abreviatura: new FormControl('', { nonNullable: true }),
    magnitud: new FormControl<Magnitud | null>(null),
    factorReferencia: new FormControl('', { nonNullable: true }),
    decimales: new FormControl<number | null>(null),
    codigoMh: new FormControl<number | null>(null),
  });

  private readonly originValue = toSignal(this.origin.valueChanges, { initialValue: this.origin.value });
  private readonly magnitudeValue = toSignal(this.form.controls.magnitud.valueChanges, { initialValue: null });
  private readonly templateValue = toSignal(this.form.controls.estandar.valueChanges, { initialValue: null });
  readonly isStandard = computed(() => !this.editing() && this.originValue() === 'standard');
  readonly reference = computed(() => {
    const magnitude = this.magnitudeValue();
    return magnitude ? this.ui.REFERENCES[magnitude] : '';
  });
  readonly templateOptions = computed(() => this.templates().filter(t => t.unidadId == null)
    .map(t => ({ value: t.estandar, label: `${t.codigo} · ${t.nombre}` })));
  readonly templateHint = computed(() => {
    const template = this.templates().find(t => t.estandar === this.templateValue());
    return template ? `${this.ui.MAGNITUDES[template.magnitud]}: ${this.equivalence(template)}. ${this.ui.FIXED_HINT}` : this.ui.FIXED_HINT;
  });
  readonly mhOptions = computed(() => (this.mh()?.catalogo ?? []).map(u => ({ value: u.codigo, label: `${u.codigo} · ${u.nombre}` })));
  private readonly mhNames = computed(() => new Map(this.mhOptions().map(o => [o.value, o.label])));
  readonly rows = computed<UnitRow[]>(() => this.items().map(u => ({
    ...u,
    abbreviation: u.abreviatura ?? '',
    magnitudeLabel: this.ui.MAGNITUDES[u.magnitud],
    equivalence: this.equivalence(u),
    mhLabel: u.codigoMh == null ? this.ui.NOT_APPLICABLE : this.mhNames().get(u.codigoMh) ?? String(u.codigoMh),
  })));
  private readonly filtered = signal(false);
  readonly canImport = computed(() => this.canWrite() && !this.filtered() && this.items().length === 0);

  private idempotencyKey: string = crypto.randomUUID();
  private lastSubmitted = '';
  private readonly requests = new Subject<void>();

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.requests.pipe(
      tap(() => { this.loading.set(true); this.loadError.set(null); }),
      switchMap(() => this.units.listar({
        activo: this.status.value,
        magnitud: this.magnitude.value ?? undefined,
        texto: this.search.value.trim(),
      }).pipe(catchError((err: ApiError) => {
        this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR);
        return of([] as UnidadResponse[]);
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => {
      this.filtered.set(!this.status.value || !!this.magnitude.value || !!this.search.value.trim());
      this.items.set(list);
      this.loading.set(false);
    });

    this.search.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.magnitude.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.status.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.origin.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.resetForm());
    this.form.controls.estandar.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(v => this.applyTemplate(v));
    this.form.controls.magnitud.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(m => this.setFactorRules(m));

    this.load();
    this.loadActive();
    this.mhService.unidades().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => this.mh.set(data),
      error: () => this.mhError.set(true),
    });
  }

  load(): void { this.requests.next(); }

  openCreate(): void {
    this.editing.set(null);
    this.origin.setValue('standard', { emitEvent: true });
    this.idempotencyKey = crypto.randomUUID();
    this.lastSubmitted = '';
    this.templatesError.set(false);
    this.units.estandar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.templates.set(list),
      error: () => this.templatesError.set(true),
    });
    this.dialogVisible.set(true);
  }

  openEdit(unit: UnidadResponse): void {
    this.editing.set(unit);
    this.resetForm();
    this.form.patchValue({
      codigo: unit.codigo, nombre: unit.nombre, abreviatura: unit.abreviatura ?? '', magnitud: unit.magnitud,
      factorReferencia: unit.factorReferencia == null ? '' : formatQuantity(unit.factorReferencia).replace(/,/g, ''),
      decimales: unit.decimales, codigoMh: unit.codigoMh,
    });
    this.dialogVisible.set(true);
  }

  save(): void {
    this.saveError.set(null);
    this.saveUses.set([]);
    if (this.form.invalid) { this.form.markAllAsTouched(); focusFirstError(this.injector); return; }
    const request = this.buildRequest();
    const current = this.editing();
    const serialized = JSON.stringify(request);
    if (!current && this.lastSubmitted && serialized !== this.lastSubmitted) { this.idempotencyKey = crypto.randomUUID(); }
    this.lastSubmitted = serialized;
    this.saving.set(true);
    const call$ = current
      ? this.units.actualizar(current.id, current.version, request)
      : this.units.crear(request, this.idempotencyKey);
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogVisible.set(false);
        this.toast.add({ severity: 'success', summary: current ? this.ui.UPDATED : this.ui.CREATED });
        this.load();
        this.loadActive();
      },
      error: (err: ApiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.saveError.set(this.describe(err, this.ui.SAVE_ERROR));
        this.saveUses.set(unitUses(err) ?? []);
      },
    });
  }

  confirmToggle(unit: UnidadResponse): void {
    this.confirm.confirm({
      header: `${unit.codigo} · ${unit.nombre}`,
      message: unit.activo ? this.ui.CONFIRM_DEACTIVATE : this.ui.CONFIRM_REACTIVATE,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: unit.activo ? this.common.DEACTIVATE : this.common.REACTIVATE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.toggle(unit),
    });
  }

  toggle(unit: UnidadResponse): void {
    this.units.cambiarEstado(unit.id, !unit.activo, unit.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: unit.activo ? this.ui.DEACTIVATED : this.ui.REACTIVATED });
        this.load();
        this.loadActive();
      },
      error: (err: ApiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        const uses = unitUses(err);
        if (uses) { this.inUse.set({ unit: `${unit.codigo} · ${unit.nombre}`, uses }); return; }
        this.toast.add({ severity: 'error', summary: this.ui.STATE_ERROR, detail: this.describe(err, '') });
        if (err.status === 409) { this.load(); }
      },
    });
  }

  importUnits(): void {
    this.importing.set(true);
    this.units.importarDeInventario().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.importing.set(false);
        const conflicts = result.conflictos.map(c => c.codigo).join(', ');
        this.toast.add({
          severity: conflicts ? 'warn' : 'success', summary: this.ui.IMPORTED(result.importadas.length),
          detail: conflicts ? this.ui.IMPORT_CONFLICTS(conflicts) : undefined,
        });
        this.load();
        this.loadActive();
      },
      error: (err: ApiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.importing.set(false);
        this.toast.add({ severity: 'error', summary: this.ui.IMPORT_ERROR, detail: this.describe(err, '') });
      },
    });
  }

  private loadActive(): void {
    this.units.listar({ activo: true }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.activeUnits.set(list),
      error: () => this.activeUnits.set([]),
    });
  }

  private equivalence(unit: Pick<UnidadResponse, 'codigo' | 'abreviatura' | 'magnitud' | 'factorReferencia'>): string {
    if (unit.factorReferencia == null) return this.ui.NO_EQUIVALENCE;
    if (unit.factorReferencia === 1) return this.ui.REFERENCE_UNIT;
    return `1 ${unit.abreviatura || unit.codigo} = ${formatQuantity(unit.factorReferencia)} ${this.ui.REFERENCES[unit.magnitud]}`;
  }

  private resetForm(): void {
    const standard = this.isStandardNow();
    this.form.reset({ estandar: null, codigo: '', nombre: '', abreviatura: '', magnitud: null, factorReferencia: '', decimales: null, codigoMh: null });
    const { estandar, magnitud, decimales } = this.form.controls;
    estandar.setValidators(standard ? Validators.required : null);
    magnitud.setValidators(standard ? null : Validators.required);
    decimales.setValidators(standard ? null : Validators.required);
    for (const control of [estandar, magnitud, decimales]) { control.updateValueAndValidity(); }
    this.setFactorRules(null);
    this.saveError.set(null);
    this.saveUses.set([]);
  }

  private isStandardNow(): boolean { return !this.editing() && this.origin.value === 'standard'; }

  private setFactorRules(magnitude: Magnitud | null): void {
    const control = this.form.controls.factorReferencia;
    const needed = !this.isStandardNow() && !!magnitude && magnitude !== 'OTRA';
    control.setValidators(needed ? [Validators.required, Validators.pattern(FACTOR_PATTERN)] : null);
    control.updateValueAndValidity();
  }

  private applyTemplate(code: string | null): void {
    const template = this.templates().find(t => t.estandar === code);
    if (!template) return;
    this.form.patchValue({
      codigo: template.codigo, nombre: template.nombre, abreviatura: template.abreviatura, codigoMh: template.codigoMh,
    });
  }

  private buildRequest(): UnidadRequest {
    const raw = this.form.getRawValue();
    const standard = this.isStandardNow();
    return {
      codigo: raw.codigo.trim(),
      nombre: raw.nombre.trim(),
      abreviatura: raw.abreviatura.trim() || null,
      estandar: standard ? raw.estandar : null,
      magnitud: standard ? null : raw.magnitud,
      factorReferencia: standard || raw.magnitud === 'OTRA' ? null : raw.factorReferencia.trim(),
      decimales: standard ? null : raw.decimales,
      codigoMh: raw.codigoMh,
    };
  }

  private describe(err: ApiError, fallback: string): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    return serverMessage(err) ?? err.userMessage ?? fallback;
  }
}
