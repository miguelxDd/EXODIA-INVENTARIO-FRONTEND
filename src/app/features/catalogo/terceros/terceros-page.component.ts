import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { PaisMh, RolTercero, TerceroRequest, TerceroResponse, TipoDocumentoTercero } from '@core/models';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { CatalogoMhService, SessionService, TerceroService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { SvAddressComponent } from '@shared/components/sv-address/sv-address.component';
import { svAddressControls } from '@shared/forms/sv-address';
import { forbiddenText } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const PAGE_SIZE = 20;
const DOC_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 -]{0,29}$/;

type TerceroForm = FormGroup<{
  tipoDocumento: FormControl<TipoDocumentoTercero>;
  numDocumento: FormControl<string>;
  nombre: FormControl<string>;
  cliente: FormControl<boolean>;
  proveedor: FormControl<boolean>;
  nrc: FormControl<string>;
  nombreComercial: FormControl<string>;
  codActividad: FormControl<string>;
  descActividad: FormControl<string>;
  departamento: FormControl<string>;
  municipio: FormControl<string>;
  distrito: FormControl<string>;
  complemento: FormControl<string>;
  telefono: FormControl<string>;
  correo: FormControl<string>;
  codigoPais: FormControl<string | null>;
}>;

const atLeastOneRole = (group: AbstractControl): ValidationErrors | null =>
  group.get('cliente')?.value || group.get('proveedor')?.value ? null : { role: true };

const optional = (max: number) => new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
const orNull = (value: string | null): string | null => value?.trim() || null;

@Component({
  selector: 'app-terceros-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [RequiereDeshabilitarDirective, FormFieldComponent, FormSectionComponent, SvAddressComponent,
    ReactiveFormsModule, TableModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DialogModule,
    InputTextModule, MessageModule, SelectModule, SelectButtonModule, TagModule, ToastModule, TooltipModule,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      @if (canCreate()) {
        <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="openCreate()" />
      }
    </div>

    <section class="surface-panel">
      @if (!canCreate() && !canEdit()) {
        <div class="note"><p-message severity="info" [text]="common.READ_ONLY_NOTE" /></div>
      }

      <div class="page-toolbar">
        <input pInputText type="search" [formControl]="search" [placeholder]="ui.SEARCH_PLACEHOLDER"
          [attr.aria-label]="common.SEARCH" class="search-input" />
        <p-select [options]="roleOptions" [formControl]="role" optionLabel="label" optionValue="value"
          [ariaLabel]="ui.COLUMNS.ROLES" appendTo="body" />
        <p-selectButton [options]="statusOptions" [formControl]="status" optionLabel="label" optionValue="value"
          [allowEmpty]="false" [ariaLabel]="ui.COLUMNS.STATUS" />
      </div>

      @if (loadError()) {
        <p-message severity="error" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      }

      <p-table [value]="items()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
        [first]="first()" [totalRecords]="total()" [loading]="loading()" [rowHover]="true"
        styleClass="p-datatable-sm" [scrollable]="true" currentPageReportTemplate="{first} - {last} de {totalRecords}"
        [showCurrentPageReport]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.DOCUMENT }}</th>
            <th>{{ ui.COLUMNS.NAME }}</th>
            <th>{{ ui.COLUMNS.ROLES }}</th>
            <th>{{ ui.COLUMNS.CONTACT }}</th>
            <th>{{ ui.COLUMNS.STATUS }}</th>
            @if (canEdit() || canToggle()) { <th class="actions-col" pFrozenColumn alignFrozen="right" [frozen]="true"><span class="sr-only">{{ common.ACTIONS }}</span></th> }
          </tr>
        </ng-template>
        <ng-template #body let-t>
          <tr>
            <td><span class="doc-type">{{ t.tipoDocumento }}</span> <code>{{ t.numDocumento }}</code></td>
            <td>{{ t.nombre }}@if (t.nombreComercial) {<br /><small class="muted">{{ t.nombreComercial }}</small>}</td>
            <td>
              @if (t.cliente) { <p-tag [value]="ui.CLIENT" severity="info" /> }
              @if (t.proveedor) { <p-tag [value]="ui.SUPPLIER" severity="warn" /> }
            </td>
            <td>{{ t.correo || t.telefono || '—' }}</td>
            <td><p-tag [value]="t.activo ? common.ACTIVE : common.INACTIVE" [severity]="t.activo ? 'success' : 'secondary'" /></td>
            @if (canEdit() || canToggle()) {
              <td class="actions-col" pFrozenColumn alignFrozen="right" [frozen]="true">
                @if (canEdit()) {
                  <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                    [pTooltip]="common.EDIT" [ariaLabel]="common.EDIT" (onClick)="openEdit(t)" />
                }
                <p-button [icon]="t.activo ? 'pi pi-ban' : 'pi pi-replay'" [text]="true" [rounded]="true"
                  [severity]="t.activo ? 'danger' : 'success'"
                  appRequiereDeshabilitar="catalogo.tercero.cambiar_estado"
                  [requiereAyuda]="t.activo ? common.DEACTIVATE : common.REACTIVATE"
                  [ariaLabel]="t.activo ? common.DEACTIVATE : common.REACTIVATE" (onClick)="confirmToggle(t)" />
              </td>
            }
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="6" class="empty-msg">
            @if (!loadError()) {
              <strong>{{ ui.EMPTY }}</strong><br />{{ ui.EMPTY_HINT }}
            }
          </td></tr>
        </ng-template>
      </p-table>
    </section>

    <p-dialog [header]="editing() ? ui.EDIT_TITLE : ui.NEW_TITLE" [visible]="dialogVisible()" (visibleChange)="dialogVisible.set($event)" [modal]="true"
      [draggable]="false" styleClass="dialog-lg" (onHide)="closeDialog()">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" id="tercero-form" novalidate>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" /> }
        <app-form-section [heading]="ui.SECTIONS.IDENTITY">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('tipoDocumento')" [label]="ui.FIELDS.DOC_TYPE" for="ter-tipo">
              <p-select inputId="ter-tipo" [options]="docTypes" formControlName="tipoDocumento" optionLabel="label"
                optionValue="value" appendTo="body" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('numDocumento')" [label]="ui.FIELDS.DOC_NUMBER" for="ter-doc" [control]="form.controls.numDocumento" [messages]="{ pattern: common.INVALID_FORMAT }">
              <input id="ter-doc" pInputText formControlName="numDocumento" maxlength="30" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('nombre')" class="span-full" [label]="ui.FIELDS.NAME" for="ter-nombre" [control]="form.controls.nombre">
              <input id="ter-nombre" pInputText formControlName="nombre" maxlength="250" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('nombreComercial')" [label]="ui.FIELDS.TRADE_NAME" for="ter-comercial" [control]="form.controls.nombreComercial">
              <input id="ter-comercial" pInputText formControlName="nombreComercial" maxlength="250" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('nrc')" [label]="ui.FIELDS.NRC" for="ter-nrc" [control]="form.controls.nrc" [hint]="ui.OPTIONAL_HINT">
              <input id="ter-nrc" pInputText formControlName="nrc" maxlength="20" autocomplete="off" />
            </app-form-field>
          </div>
        </app-form-section>
        <app-form-section [heading]="ui.SECTIONS.ROLES">
          <div class="form-grid">
            <div class="form-check">
              <p-checkbox inputId="ter-cliente" formControlName="cliente" [binary]="true" />
              <label for="ter-cliente">{{ ui.FIELDS.CLIENT }} <span class="field-hint">{{ ui.CLIENT_HINT }}</span></label>
            </div>
            <div class="form-check">
              <p-checkbox inputId="ter-proveedor" formControlName="proveedor" [binary]="true" />
              <label for="ter-proveedor">{{ ui.FIELDS.SUPPLIER }} <span class="field-hint">{{ ui.SUPPLIER_HINT }}</span></label>
            </div>
          </div>
          @if (roleMissing()) { <small class="field-error" role="alert">{{ ui.ROLE_REQUIRED }}</small> }
        </app-form-section>
        <app-form-section [heading]="ui.SECTIONS.ADDRESS">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('codActividad')" [label]="ui.FIELDS.ACTIVITY_CODE" for="ter-cod" [control]="form.controls.codActividad" [hint]="ui.CODE_HINT">
              <input id="ter-cod" pInputText formControlName="codActividad" maxlength="10" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('descActividad')" [label]="ui.FIELDS.ACTIVITY_DESC" for="ter-desc" [control]="form.controls.descActividad">
              <input id="ter-desc" pInputText formControlName="descActividad" maxlength="250" autocomplete="off" />
            </app-form-field>
          </div>
          <div class="form-grid">
            <app-form-field [label]="ui.FIELDS.COUNTRY" for="ter-pais" [hint]="ui.COUNTRY_HINT"
              [error]="fieldErrors.of('codigoPais') ?? (countriesError() ? ui.COUNTRY_ERROR : null)">
              <p-select inputId="ter-pais" [options]="countries()" formControlName="codigoPais" optionLabel="nombre"
                optionValue="codigo" [filter]="true" [showClear]="true" [virtualScroll]="true" [virtualScrollItemSize]="36" appendTo="body" />
            </app-form-field>
          </div>
          <app-sv-address [form]="form" idPrefix="ter" />
        </app-form-section>
        <app-form-section [heading]="ui.SECTIONS.CONTACT">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('telefono')" [label]="ui.FIELDS.PHONE" for="ter-tel" [control]="form.controls.telefono">
              <input id="ter-tel" pInputText formControlName="telefono" maxlength="30" autocomplete="off" type="tel" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('correo')" [label]="ui.FIELDS.EMAIL" for="ter-correo" [control]="form.controls.correo">
              <input id="ter-correo" pInputText formControlName="correo" maxlength="100" autocomplete="off" type="email" />
            </app-form-field>
          </div>
        </app-form-section>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogVisible.set(false)" />
        <p-button [label]="editing() ? common.SAVE : common.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .search-input { width: min(22rem, 100%); }
    .actions-col { width: 7rem; text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); color: var(--p-text-color); padding: 0.15em 0.4em; border-radius: 4px; }
    .doc-type { color: var(--p-text-muted-color); font-size: 0.8em; }
    .muted { color: var(--p-text-muted-color); }
    .note { margin-bottom: 1rem; }
  `,
})
export class TercerosPageComponent {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly terceros = inject(TerceroService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly session = inject(SessionService);
  private readonly catalogoMh = inject(CatalogoMhService);

  readonly ui = CATALOGO_UI.PARTIES;
  readonly common = CATALOGO_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly docTypes = [...CATALOGO_UI.PARTIES.DOC_TYPES];
  readonly statusOptions = [
    { label: CATALOGO_UI.COMMON.STATUS_ACTIVE, value: true },
    { label: CATALOGO_UI.COMMON.STATUS_INACTIVE, value: false },
  ];
  readonly roleOptions: { label: string; value: RolTercero | null }[] = [
    { label: CATALOGO_UI.PARTIES.ROLE_ALL, value: null },
    { label: CATALOGO_UI.PARTIES.ROLE_CLIENT, value: 'CLIENTE' },
    { label: CATALOGO_UI.PARTIES.ROLE_SUPPLIER, value: 'PROVEEDOR' },
  ];

  readonly canCreate = computed(() => this.session.can('catalogo.tercero.crear'));
  readonly canEdit = computed(() => this.session.can('catalogo.tercero.editar'));
  readonly canToggle = computed(() => this.session.can('catalogo.tercero.cambiar_estado'));
  readonly items = signal<TerceroResponse[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editing = signal<TerceroResponse | null>(null);
  readonly submitted = signal(false);
  readonly roleMissing = signal(false);
  readonly countries = signal<PaisMh[]>([]);
  readonly countriesError = signal(false);

  readonly dialogVisible = signal(false);

  readonly search = new FormControl('', { nonNullable: true });
  readonly status = new FormControl(true, { nonNullable: true });
  readonly role = new FormControl<RolTercero | null>(null);
  readonly form: TerceroForm = new FormGroup({
    tipoDocumento: new FormControl<TipoDocumentoTercero>('13', { nonNullable: true }),
    numDocumento: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(DOC_PATTERN)] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(250)] }),
    cliente: new FormControl(true, { nonNullable: true }),
    proveedor: new FormControl(false, { nonNullable: true }),
    nrc: optional(20), nombreComercial: optional(250), codActividad: optional(10), descActividad: optional(250),
    ...svAddressControls(), telefono: optional(30),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100), Validators.email] }),
    codigoPais: new FormControl<string | null>(null),
  }, { validators: [atLeastOneRole] });

  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  private readonly loadRequests = new Subject<void>();

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.loadCountries();
    this.listen();
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    this.status.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.role.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  private loadCountries(): void {
    this.countriesError.set(false);
    this.catalogoMh.paises().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.countries.set(list),
      error: () => this.countriesError.set(true),
    });
  }

  invalid(name: keyof TerceroForm['controls']): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }
  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  reload(): void {
    this.first.set(0);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.loadRequests.next();
  }

  private listen(): void {
    this.loadRequests.pipe(
      switchMap(() => this.terceros.listar({
      texto: this.search.value.trim(),
      activo: this.status.value,
      rol: this.role.value ?? undefined,
      pagina: Math.floor(this.first() / PAGE_SIZE),
      tamano: PAGE_SIZE,
    }).pipe(
        tap(page => { this.items.set(page.contenido); this.total.set(page.total); this.loading.set(false); }),
        catchError((err: HttpErrorResponse & { userMessage?: string }) => {
          this.items.set([]);
          this.total.set(0);
          this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR);
          this.loading.set(false);
          return of(null);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  openCreate(): void {
    this.resetForm();
    if (this.countries().length === 0) { this.loadCountries(); }
    this.editing.set(null);
    this.idempotencyKey = crypto.randomUUID();
    this.lastSubmitted = '';
    this.dialogVisible.set(true);
  }

  openEdit(t: TerceroResponse): void {
    this.resetForm();
    if (this.countries().length === 0) { this.loadCountries(); }
    this.editing.set(t);
    this.form.setValue({
      tipoDocumento: t.tipoDocumento, numDocumento: t.numDocumento, nombre: t.nombre,
      cliente: t.cliente, proveedor: t.proveedor,
      nrc: t.nrc ?? '', nombreComercial: t.nombreComercial ?? '', codActividad: t.codActividad ?? '',
      descActividad: t.descActividad ?? '', departamento: t.departamento ?? '', municipio: t.municipio ?? '', distrito: t.distrito ?? '',
      complemento: t.complemento ?? '', telefono: t.telefono ?? '', correo: t.correo ?? '', codigoPais: t.codigoPais ?? null,
    });
    this.dialogVisible.set(true);
  }

  closeDialog(): void { this.resetForm(); }

  save(): void {
    this.submitted.set(true);
    this.saveError.set(null);
    this.roleMissing.set(this.form.hasError('role'));
    if (this.form.invalid) { this.form.markAllAsTouched(); focusFirstError(this.injector); return; }
    const v = this.form.getRawValue();
    const request: TerceroRequest = {
      tipoDocumento: v.tipoDocumento, numDocumento: v.numDocumento.trim(), nombre: v.nombre.trim(),
      cliente: v.cliente, proveedor: v.proveedor,
      nrc: orNull(v.nrc), nombreComercial: orNull(v.nombreComercial), codActividad: orNull(v.codActividad),
      descActividad: orNull(v.descActividad), departamento: orNull(v.departamento), municipio: orNull(v.municipio), distrito: orNull(v.distrito),
      complemento: orNull(v.complemento), telefono: orNull(v.telefono), correo: orNull(v.correo),
      codigoPais: v.codigoPais,
    };
    const current = this.editing();
    const serialized = JSON.stringify(request);
    // Same key only while retrying the same payload; edited data is a different command.
    if (!current && serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.saving.set(true);
    const call$ = current
      ? this.terceros.actualizar(current.id, current.version, request)
      : this.terceros.crear(request, this.idempotencyKey);
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogVisible.set(false);
        this.toast.add({ severity: 'success', summary: current ? this.ui.UPDATED : this.ui.CREATED });
        this.idempotencyKey = crypto.randomUUID();
        this.lastSubmitted = '';
        this.load();
      },
      error: (err: HttpErrorResponse & { userMessage?: string }) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.saveError.set(this.describe(err, this.ui.SAVE_ERROR));
      },
    });
  }

  confirmToggle(t: TerceroResponse): void {
    this.confirm.confirm({
      message: t.activo ? this.ui.CONFIRM_DEACTIVATE : this.ui.CONFIRM_REACTIVATE,
      header: t.numDocumento,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: t.activo ? this.common.DEACTIVATE : this.common.REACTIVATE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.toggle(t),
    });
  }

  private toggle(t: TerceroResponse): void {
    this.terceros.cambiarEstado(t.id, !t.activo, t.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: t.activo ? this.ui.DEACTIVATED : this.ui.REACTIVATED });
        this.load();
      },
      error: (err: HttpErrorResponse & { userMessage?: string }) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.toast.add({ severity: 'error', summary: this.ui.STATE_ERROR, detail: this.describe(err, '') });
        if (err.status === 409) { this.load(); }
      },
    });
  }

  private describe(err: HttpErrorResponse & { userMessage?: string }, fallback: string): string {
    if (err.status === 409) { return this.common.CONFLICT_HINT; }
    if (err.status === 403) { return forbiddenText(err, this.common.FORBIDDEN_HINT); }
    return err.userMessage ?? fallback;
  }

  private resetForm(): void {
    this.form.reset({ tipoDocumento: '13', cliente: true, proveedor: false });
    this.submitted.set(false);
    this.roleMissing.set(false);
    this.saveError.set(null);
  }
}
