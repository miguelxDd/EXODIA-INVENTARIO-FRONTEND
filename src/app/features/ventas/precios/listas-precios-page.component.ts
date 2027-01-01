import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { VENTAS_UI } from '@core/constants';
import { AlcanceLista, CanalVenta, ListaPrecios, Sucursal, TipoDocumentoVenta, UnidadSeleccion } from '@core/models';
import { ListaPreciosService, ScopeOptionsService } from '@core/services';
import { optionBody } from '@core/utils/unidad-opcion';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ServerFieldErrors, serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { showFieldErrors } from '../field-errors';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { UiError, fromIsoDate, serverDetail, toIsoDate } from '../ventas/venta-utils';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

type ScopeForm = FormGroup<{
  clienteId: FormControl<number | null>;
  canal: FormControl<string | null>;
  sucursalId: FormControl<number | null>;
}>;

function scopeForm(scope?: AlcanceLista): ScopeForm {
  return new FormGroup({
    clienteId: new FormControl<number | null>(scope?.clienteId ?? null),
    canal: new FormControl<string | null>(scope?.canal ?? null),
    sucursalId: new FormControl<number | null>(scope?.sucursalId ?? null),
  });
}

@Component({
  selector: 'app-listas-precios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, DatePickerModule, FechaInicialDirective, DialogModule, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, TableModule, TagModule, ToastModule, CurrencyPipe, IsoDatePipe,
    FormFieldComponent, ProductoPickerComponent, TerceroLabelComponent, TerceroPickerComponent, UnidadPickerComponent,
    RequiereDeshabilitarDirective,
  ],
  template: `
    <p-toast />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="goBack()" />
        <p-button appRequiereDeshabilitar="ventas.precio.gestionar" [label]="ui.NEW" icon="pi pi-plus" (onClick)="openList()" />
      </div>
    </div>

    @if (loadError()) {
      <div class="stack" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    }

    <div class="surface-panel">
    <p-table [value]="lists()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
      <ng-template #header>
        <tr>
          <th>{{ ui.NAME }}</th><th>{{ ui.VALIDITY }}</th><th class="num">{{ ui.PRIORITY }}</th><th>{{ ui.SCOPE }}</th>
          <th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th>
        </tr>
      </ng-template>
      <ng-template #body let-row>
        <tr>
          <td>{{ row.codigo }} · {{ row.nombre }}</td>
          <td>{{ row.vigenteDesde | isoDate }} – {{ row.vigenteHasta ? (row.vigenteHasta | isoDate) : ui.OPEN_END }}</td>
          <td class="num">{{ row.prioridad }}</td>
          <td>
            @for (scope of row.alcances; track $index) {
              <div>
                @if (scope.clienteId !== null) { <app-tercero-label [id]="scope.clienteId" /> }
                @if (scope.canal !== null) { <span> {{ channelName(scope.canal) }}</span> }
                @if (scope.sucursalId !== null) { <span> {{ branchName(scope.sucursalId) }}</span> }
              </div>
            } @empty { {{ ui.SCOPE_ALL }} }
          </td>
          <td><p-tag [severity]="row.activa ? 'success' : 'secondary'" [value]="row.activa ? ui.ACTIVE : ui.INACTIVE" /></td>
          <td>
            <p-button appRequiereDeshabilitar="ventas.precio.gestionar" icon="pi pi-pencil" [text]="true" [rounded]="true"
              [requiereAyuda]="ui.EDIT" [ariaLabel]="ui.EDIT" (onClick)="openList(row)" />
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="6" class="empty-msg">{{ loadError() ? '' : ui.EMPTY }}</td></tr>
      </ng-template>
    </p-table>
    </div>

    <section class="surface-panel">
    <div class="section-head">
      <h2>{{ ui.CHANNELS }}</h2>
      <p-button appRequiereDeshabilitar="ventas.precio.gestionar" [label]="ui.NEW_CHANNEL" icon="pi pi-plus"
        severity="secondary" [outlined]="true" size="small" (onClick)="openChannel()" />
    </div>
    <ul class="channels">
      @for (channel of channels(); track channel.id) {
        <li>
          <span>{{ channel.codigo }} · {{ channel.nombre }}</span>
          @if (channel.predeterminado) { <p-tag severity="info" [value]="ui.DEFAULT" /> }
          @if (!channel.activo) { <p-tag severity="secondary" [value]="ui.INACTIVE" /> }
          <p-button appRequiereDeshabilitar="ventas.precio.gestionar" icon="pi pi-pencil" [text]="true" [rounded]="true"
            [requiereAyuda]="ui.EDIT_CHANNEL" [ariaLabel]="ui.EDIT_CHANNEL" (onClick)="openChannel(channel)" />
        </li>
      } @empty { <li class="muted">{{ ui.NO_CHANNELS }}</li> }
    </ul>

    </section>

    <section class="surface-panel">
    <div class="section-head"><h2>{{ ui.CHECK }}</h2></div>
    <form class="form" [formGroup]="check" (ngSubmit)="consult()" novalidate>
      <div class="form-grid form-grid--3">
        <app-form-field [label]="ui.CHECK_PRODUCT" for="lp-producto" [control]="check.controls.productoId">
          <app-producto-picker formControlName="productoId" inputId="lp-producto" />
        </app-form-field>
        @if (check.controls.productoId.value !== null) {
          <div class="form-field">
            <label for="lp-unidad">{{ ui.CHECK_UNIT }}</label>
            <app-unidad-picker inputId="lp-unidad" [productoId]="check.controls.productoId.value" uso="venta"
              (selectionChange)="unit.set($event)" />
          </div>
        }
        <app-form-field [label]="ui.CUSTOMER" for="lp-cliente">
          <app-tercero-picker formControlName="clienteId" partyRole="CLIENTE" inputId="lp-cliente" />
        </app-form-field>
        <app-form-field [label]="ui.CHANNEL" for="lp-canal">
          <p-select inputId="lp-canal" formControlName="canal" [options]="channelOptions()" optionLabel="label" optionValue="value" appendTo="body" />
        </app-form-field>
        @if (branches().length > 1) {
          <app-form-field [label]="ui.BRANCH" for="lp-sucursal">
            <p-select inputId="lp-sucursal" formControlName="sucursalId" [options]="branchOptions()" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
        }
        <app-form-field [label]="ui.CHECK_QUANTITY" for="lp-cantidad">
          <p-inputNumber inputId="lp-cantidad" formControlName="cantidad" [min]="0" [maxFractionDigits]="4" [useGrouping]="false" />
        </app-form-field>
        <app-form-field [label]="ui.CHECK_DATE" for="lp-fecha" [control]="check.controls.fecha">
          <p-datepicker appFechaInicial inputId="lp-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
        </app-form-field>
        <app-form-field [label]="ui.CHECK_DOCUMENT" for="lp-documento">
          <p-select inputId="lp-documento" formControlName="tipoDocumento" [options]="documents" optionLabel="label" optionValue="value" appendTo="body" />
        </app-form-field>
      </div>
      <div><p-button type="submit" [label]="ui.CHECK_SUBMIT" icon="pi pi-search" [loading]="consulting()" /></div>
      @if (answer(); as result) {
        <div role="status">
          @if (result.precio === null) {
            <p-message severity="warn" [text]="ui.CHECK_NONE" />
          } @else {
            <p-message severity="success" [text]="ui.CHECK_RESULT((result.precio | currency: 'USD' : 'symbol' : '1.2-6')!,
              result.listaPrecioNombre ?? ui.GENERAL, ui.LEVELS[result.nivelPrecio ?? 'GENERAL'])" />
          }
        </div>
      }
      @if (checkError()) { <p-message severity="error" [text]="checkError()!" role="alert" /> }
    </form>

    </section>

    <p-dialog [header]="editing() ? ui.EDIT : ui.NEW" [visible]="listVisible()" (visibleChange)="listVisible.set($event)"
      [modal]="true" styleClass="dialog-md">
      <form class="form" [formGroup]="listForm" (ngSubmit)="saveList()" novalidate>
        @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }
        <div class="form-grid">
          <app-form-field [label]="ui.CODE" for="ls-codigo" [control]="listForm.controls.codigo" [error]="listFields.of('codigo')">
            <input pInputText id="ls-codigo" formControlName="codigo" maxlength="20" [readonly]="!!editing()" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.NAME" for="ls-nombre" [control]="listForm.controls.nombre" [error]="listFields.of('nombre')">
            <input pInputText id="ls-nombre" formControlName="nombre" maxlength="100" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.FROM" for="ls-desde" [control]="listForm.controls.vigenteDesde" [error]="listFields.of('vigenteDesde')">
            <p-datepicker appFechaInicial inputId="ls-desde" formControlName="vigenteDesde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.TO" for="ls-hasta" [error]="listFields.of('vigenteHasta')">
            <p-datepicker appFechaInicial inputId="ls-hasta" formControlName="vigenteHasta" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.PRIORITY" for="ls-prioridad" [control]="listForm.controls.prioridad" [error]="listFields.of('prioridad')">
            <p-inputNumber inputId="ls-prioridad" formControlName="prioridad" [min]="0" [max]="999" [useGrouping]="false" />
          </app-form-field>
          <div class="form-check">
            <p-checkbox inputId="ls-activa" formControlName="activa" [binary]="true" />
            <label for="ls-activa">{{ ui.ACTIVE }}</label>
          </div>
        </div>
        <fieldset class="form-fieldset" formArrayName="alcances">
          <legend>{{ ui.SCOPE }}</legend>
          <p class="muted">{{ ui.SCOPE_HINT }}</p>
          @for (scope of listForm.controls.alcances.controls; track scope; let i = $index) {
            <div class="scope" [formGroupName]="i">
              <app-form-field [label]="ui.CUSTOMER" [for]="'ls-cliente-' + i"
                [error]="emptyScope() === i ? ui.EMPTY_SCOPE : listFields.of('alcances.' + i + '.clienteId')">
                <app-tercero-picker formControlName="clienteId" partyRole="CLIENTE" [inputId]="'ls-cliente-' + i" />
              </app-form-field>
              <app-form-field [label]="ui.CHANNEL" [for]="'ls-canal-' + i" [error]="listFields.of('alcances.' + i + '.canal')">
                <p-select [inputId]="'ls-canal-' + i" formControlName="canal" [options]="channelOptions()" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              <app-form-field [label]="ui.BRANCH" [for]="'ls-sucursal-' + i" [error]="listFields.of('alcances.' + i + '.sucursalId')">
                <p-select [inputId]="'ls-sucursal-' + i" formControlName="sucursalId" [options]="branchOptions()" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              <p-button type="button" icon="pi pi-times" severity="danger" [text]="true" [rounded]="true"
                [ariaLabel]="ui.REMOVE_SCOPE" (onClick)="listForm.controls.alcances.removeAt(i)" />
            </div>
          }
          <p-button type="button" [label]="ui.ADD_SCOPE" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="addScope()" />
        </fieldset>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="listVisible.set(false)" />
        <p-button type="button" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="saveList()" />
      </ng-template>
    </p-dialog>

    <p-dialog [header]="editingChannel() ? ui.EDIT_CHANNEL : ui.NEW_CHANNEL" [visible]="channelVisible()"
      (visibleChange)="channelVisible.set($event)" [modal]="true" styleClass="dialog-sm">
      <form class="form" [formGroup]="channelForm" (ngSubmit)="saveChannel()" novalidate>
        @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }
        <div class="form-grid form-grid--1">
          <app-form-field [label]="ui.CODE" for="cn-codigo" [control]="channelForm.controls.codigo" [error]="channelFields.of('codigo')">
            <input pInputText id="cn-codigo" formControlName="codigo" maxlength="20" [readonly]="!!editingChannel()" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.NAME" for="cn-nombre" [control]="channelForm.controls.nombre" [error]="channelFields.of('nombre')">
            <input pInputText id="cn-nombre" formControlName="nombre" maxlength="60" autocomplete="off" />
          </app-form-field>
          <div class="form-check">
            <p-checkbox inputId="cn-activo" formControlName="activo" [binary]="true" />
            <label for="cn-activo">{{ ui.ACTIVE }}</label>
          </div>
          <div class="form-check">
            <p-checkbox inputId="cn-defecto" formControlName="predeterminado" [binary]="true" />
            <label for="cn-defecto">{{ ui.DEFAULT }}</label>
          </div>
        </div>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="channelVisible.set(false)" />
        <p-button type="button" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="saveChannel()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; }
    .muted { color: var(--p-text-muted-color); }
    .num { text-align: right; white-space: nowrap; }
    .section-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
    .channels { list-style: none; margin: 0; padding: 0; }
    .channels li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .scope { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.5rem; }
    .scope app-form-field { flex: 1 1 12rem; }
  `,
})
export class ListasPreciosPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(ListaPreciosService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);

  readonly ui = VENTAS_UI.LISTS;
  readonly retry = VENTAS_UI.COMMON.RETRY;
  readonly documents: { value: TipoDocumentoVenta; label: string }[] = [
    { value: '01', label: '01' }, { value: '03', label: '03' },
  ];

  readonly lists = signal<ListaPrecios[]>([]);
  readonly channels = signal<CanalVenta[]>([]);
  readonly branches = signal<readonly Sucursal[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly listVisible = signal(false);
  readonly editing = signal<ListaPrecios | null>(null);
  readonly channelVisible = signal(false);
  readonly editingChannel = signal<CanalVenta | null>(null);
  readonly unit = signal<UnidadSeleccion | null>(null);
  readonly consulting = signal(false);
  readonly checkError = signal<string | null>(null);
  readonly answer = signal<{ precio: number | null; listaPrecioNombre: string | null; nivelPrecio: keyof typeof VENTAS_UI.LISTS.LEVELS | null } | null>(null);

  readonly channelOptions = computed(() => [
    { value: null as string | null, label: this.ui.ANY },
    ...this.channels().map(c => ({ value: c.codigo as string | null, label: c.nombre })),
  ]);
  readonly branchOptions = computed(() => [
    { value: null as number | null, label: this.ui.ANY },
    ...this.branches().map(b => ({ value: b.id as number | null, label: b.nombre })),
  ]);

  readonly listForm = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9_-]{1,20}$/)] }),
    nombre: new FormControl('', { nonNullable: true, validators: Validators.required }),
    vigenteDesde: new FormControl<Date | null>(null, Validators.required),
    vigenteHasta: new FormControl<Date | null>(null),
    prioridad: new FormControl<number | null>(0, Validators.required),
    activa: new FormControl(true, { nonNullable: true }),
    alcances: new FormArray<ScopeForm>([]),
  });
  readonly channelForm = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9_-]{1,20}$/)] }),
    nombre: new FormControl('', { nonNullable: true, validators: Validators.required }),
    activo: new FormControl(true, { nonNullable: true }),
    predeterminado: new FormControl(false, { nonNullable: true }),
  });
  readonly listFields = serverFieldErrors([this.listForm]);
  readonly channelFields = serverFieldErrors([this.channelForm]);
  readonly emptyScope = signal<number | null>(null);
  private readonly injector = inject(Injector);
  readonly check = new FormGroup({
    productoId: new FormControl<number | null>(null, Validators.required),
    clienteId: new FormControl<number | null>(null),
    canal: new FormControl<string | null>(null),
    sucursalId: new FormControl<number | null>(null),
    cantidad: new FormControl<number | null>(1),
    fecha: new FormControl<Date | null>(businessNow(), Validators.required),
    tipoDocumento: new FormControl<TipoDocumentoVenta>('01', { nonNullable: true }),
  });

  private idempotencyKey = '';
  private lastSubmitted = '';

  constructor() {
    this.load();
    this.scopeOptions.branches().pipe(takeUntilDestroyed()).subscribe({
      next: branches => this.branches.set(branches),
      // Without branches the scope simply cannot name one.
      error: () => undefined,
    });
    this.check.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.answer.set(null));
    this.check.controls.productoId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.unit.set(null));
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.listas().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: lists => { this.lists.set(lists); this.loading.set(false); },
      error: (err: UiError) => { this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR); this.loading.set(false); },
    });
    this.service.canales().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: channels => this.channels.set(channels),
      error: (err: UiError) => this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR),
    });
  }

  channelName(code: string): string {
    return this.channels().find(c => c.codigo === code)?.nombre ?? code;
  }

  branchName(id: number): string {
    return this.branches().find(b => b.id === id)?.nombre ?? '';
  }

  addScope(scope?: AlcanceLista): void {
    this.listForm.controls.alcances.push(scopeForm(scope));
  }

  openList(list: ListaPrecios | null = null): void {
    this.editing.set(list);
    this.saveError.set(null);
    this.listFields.clear();
    this.emptyScope.set(null);
    this.listForm.controls.alcances.clear();
    this.listForm.reset({
      codigo: list?.codigo ?? '',
      nombre: list?.nombre ?? '',
      vigenteDesde: list ? fromIsoDate(list.vigenteDesde) : businessNow(),
      vigenteHasta: list?.vigenteHasta ? fromIsoDate(list.vigenteHasta) : null,
      prioridad: list?.prioridad ?? 0,
      activa: list?.activa ?? true,
    });
    list?.alcances.forEach(scope => this.addScope(scope));
    this.listVisible.set(true);
  }

  saveList(): void {
    if (this.saving()) return;
    this.emptyScope.set(null);
    if (this.listForm.invalid) { this.listForm.markAllAsTouched(); focusFirstError(this.injector); return; }
    const value = this.listForm.getRawValue();
    const empty = value.alcances.findIndex(a => a.clienteId === null && a.canal === null && a.sucursalId === null);
    if (empty >= 0) {
      this.emptyScope.set(empty);
      focusFirstError(this.injector);
      return;
    }
    const body = {
      codigo: value.codigo,
      nombre: value.nombre.trim(),
      vigenteDesde: toIsoDate(value.vigenteDesde!),
      vigenteHasta: value.vigenteHasta ? toIsoDate(value.vigenteHasta) : null,
      prioridad: value.prioridad!,
      activa: value.activa,
      alcances: value.alcances,
    };
    const signature = JSON.stringify(body);
    if (signature !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = signature;
    }
    const current = this.editing();
    this.save(current
      ? this.service.actualizarLista(current.id, current.version, body)
      : this.service.crearLista(body, this.idempotencyKey), () => this.listVisible.set(false), this.listFields, [
      'codigo', 'nombre', 'vigenteDesde', 'vigenteHasta', 'prioridad',
      'alcances.*.clienteId', 'alcances.*.canal', 'alcances.*.sucursalId',
    ]);
  }

  openChannel(channel: CanalVenta | null = null): void {
    this.editingChannel.set(channel);
    this.saveError.set(null);
    this.channelFields.clear();
    this.channelForm.reset({
      codigo: channel?.codigo ?? '',
      nombre: channel?.nombre ?? '',
      activo: channel?.activo ?? true,
      predeterminado: channel?.predeterminado ?? false,
    });
    this.channelVisible.set(true);
  }

  saveChannel(): void {
    if (this.saving()) return;
    if (this.channelForm.invalid) { this.channelForm.markAllAsTouched(); focusFirstError(this.injector); return; }
    const body = this.channelForm.getRawValue();
    const current = this.editingChannel();
    this.save(current
      ? this.service.actualizarCanal(current.id, current.version, body)
      : this.service.crearCanal(body), () => this.channelVisible.set(false), this.channelFields, ['codigo', 'nombre']);
  }

  consult(): void {
    if (this.consulting()) return;
    if (this.check.invalid) { this.check.markAllAsTouched(); return; }
    const value = this.check.getRawValue();
    const unit = this.unit();
    this.consulting.set(true);
    this.checkError.set(null);
    this.service.aplicable({
      ...value,
      ...(unit ? optionBody(unit) : {}),
      productoId: value.productoId!,
      fecha: toIsoDate(value.fecha!),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.consulting.set(false); this.answer.set(result); },
      error: (err: UiError) => {
        this.consulting.set(false);
        this.checkError.set(serverDetail(err) || (err.userMessage ?? this.ui.CHECK_ERROR));
      },
    });
  }

  goBack(): void { void this.router.navigate(['/ventas/precios']); }

  private save(
    request: import('rxjs').Observable<unknown>, close: () => void, fields: ServerFieldErrors, shown: readonly string[],
  ): void {
    this.saving.set(true);
    this.saveError.set(null);
    fields.clear();
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.lastSubmitted = '';
        close();
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
        this.load();
      },
      error: (err: UiError) => {
        this.saving.set(false);
        const banner = showFieldErrors(fields, err, shown);
        this.saveError.set(banner ?? (serverDetail(err) || (err.userMessage ?? this.ui.SAVE_ERROR)));
        if (banner) focusFirstError(this.injector);
      },
    });
  }
}
