import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { CATALOGO_UI } from '@core/constants';
import { PresentacionRequest, PresentacionResponse, ProductoResponse, UnidadResponse, UnidadesMh } from '@core/models';
import { CatalogoMhService, PresentacionService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { forbiddenText, serverMessage } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type ApiError = HttpErrorResponse & { userMessage?: string };

interface PresentationRow extends PresentacionResponse {
  equivalence: string;
  mhLabel: string;
}

@Component({
  selector: 'app-producto-presentaciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, SelectModule,
    TableModule, TagModule, TooltipModule, FormFieldComponent, ScanInputDirective,
  ],
  template: `
    <p class="muted">{{ ui.INTRO(baseName()) }}</p>

    @if (loadError()) {
      <p-message severity="error" [text]="loadError()!" />
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
    } @else {
      <p-table [value]="rows()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.NAME }}</th><th class="wide-only">{{ ui.COLUMNS.EQUIVALENCE }}</th><th class="wide-only">{{ ui.COLUMNS.BARCODE }}</th>
            <th class="wide-only">{{ ui.COLUMNS.USE }}</th><th class="wide-only">{{ ui.COLUMNS.MH }}</th>
            @if (canWrite()) { <th><span class="sr-only">{{ common.ACTIONS }}</span></th> }
          </tr>
        </ng-template>
        <ng-template #body let-p>
          <tr>
            <td class="name">{{ p.nombre }} @if (!p.activo) { <p-tag [value]="common.INACTIVE" severity="secondary" /> }
              <small class="narrow-only muted">{{ p.equivalence }}</small>
              @if (p.codigoBarras) { <code class="narrow-only">{{ p.codigoBarras }}</code> }
              @if (p.gtin14) { <small class="narrow-only muted">{{ ui.GTIN(p.gtin14) }}</small> }
            </td>
            <td class="nowrap wide-only">{{ p.equivalence }}</td>
            <td class="wide-only">
              @if (p.codigoBarras) { <code>{{ p.codigoBarras }}</code> } @else { — }
              @if (p.gtin14) { <small class="muted gtin">{{ ui.GTIN(p.gtin14) }}</small> }
            </td>
            <td class="nowrap wide-only">
              @if (p.paraCompra) { <p-tag [value]="ui.PURCHASE" severity="info" /> }
              @if (p.paraVenta) { <p-tag [value]="ui.SALE" severity="success" /> }
            </td>
            <td class="wide-only">{{ p.mhLabel }}</td>
            @if (canWrite()) {
              <td class="nowrap">
                <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                  [pTooltip]="common.EDIT" [ariaLabel]="ui.EDIT(p.nombre)" (onClick)="edit(p)" />
                <p-button [icon]="p.activo ? 'pi pi-ban' : 'pi pi-replay'" [text]="true" [rounded]="true"
                  [severity]="p.activo ? 'danger' : 'success'" [pTooltip]="p.activo ? common.DEACTIVATE : common.REACTIVATE"
                  [ariaLabel]="p.activo ? ui.DEACTIVATE(p.nombre) : ui.REACTIVATE(p.nombre)" (onClick)="toggle(p)" />
              </td>
            }
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
    }

    @if (canWrite()) {
      <form class="form presentation-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h3>{{ editing() ? ui.EDIT_TITLE : ui.ADD_TITLE }}</h3>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" /> }
        <div class="form-grid">
          <app-form-field [error]="fieldErrors.of('nombre')" [label]="ui.FIELDS.NAME" for="pres-name" [control]="form.controls.nombre">
            <input id="pres-name" pInputText formControlName="nombre" maxlength="60" autocomplete="off" [placeholder]="ui.NAME_PLACEHOLDER" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('factor')" [label]="ui.FACTOR_LABEL(baseName())" for="pres-factor" [control]="form.controls.factor"
            [hint]="editing() ? ui.FACTOR_LOCKED : ui.FACTOR_HINT" [messages]="{ integer: ui.FACTOR_INTEGER(baseName()) }">
            <p-inputnumber inputId="pres-factor" formControlName="factor" [min]="0" [maxFractionDigits]="6" locale="en-US" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('codigoBarras')" [label]="ui.FIELDS.BARCODE" for="pres-barcode" [hint]="ui.BARCODE_HINT">
            <input id="pres-barcode" pInputText formControlName="codigoBarras" maxlength="48" autocomplete="off"
              scanInput (scanned)="form.controls.codigoBarras.setValue($event)" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('codigoMh')" [label]="ui.FIELDS.MH" for="pres-mh" [hint]="ui.MH_HINT">
            <p-select inputId="pres-mh" formControlName="codigoMh" [options]="mhOptions()" optionLabel="label" optionValue="value"
              [filter]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
        </div>
        <div class="checks">
          <div class="form-check">
            <p-checkbox inputId="pres-buy" formControlName="paraCompra" [binary]="true" />
            <label for="pres-buy">{{ ui.FIELDS.PURCHASE }}</label>
          </div>
          <div class="form-check">
            <p-checkbox inputId="pres-sell" formControlName="paraVenta" [binary]="true" />
            <label for="pres-sell">{{ ui.FIELDS.SALE }}</label>
          </div>
        </div>
        @if (preview(); as text) { <p class="preview" role="status">{{ text }}</p> }
        <div class="actions">
          @if (editing()) { <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="reset()" /> }
          <p-button type="submit" [label]="editing() ? common.SAVE : ui.ADD" icon="pi pi-check" [loading]="saving()" />
        </div>
      </form>
    }
  `,
  styles: `
    .gtin { display: block; }
    .presentation-form { margin-top: 1.5rem; }
    .presentation-form h3 { margin: 0 0 0.75rem; font-size: 1rem; }
    .checks { display: flex; flex-wrap: wrap; gap: 0.5rem 1.5rem; }
    .preview { font-weight: 600; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; margin-top: 0.75rem; }
    .muted { margin-top: 0; color: var(--p-text-muted-color); }
    .name { min-width: 9rem; }
    .nowrap { white-space: nowrap; }
    code.narrow-only { width: fit-content; }
    .narrow-only { display: none; }
    @media (max-width: 900px) {
      .narrow-only { display: block; }
      .wide-only { display: none; }
    }
  `,
})
export class ProductoPresentacionesComponent {
  private readonly service = inject(PresentacionService);
  private readonly mhService = inject(CatalogoMhService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly producto = input.required<ProductoResponse>();
  readonly units = input<UnidadResponse[]>([]);
  readonly canWrite = input(false);

  readonly ui = CATALOGO_UI.PRESENTATIONS;
  readonly common = CATALOGO_UI.COMMON;
  readonly items = signal<PresentacionResponse[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editing = signal<PresentacionResponse | null>(null);
  private readonly mh = signal<UnidadesMh | null>(null);
  private readonly typed = signal<{ name: string; factor: number | null }>({ name: '', factor: null });

  private readonly baseUnit = computed(() => this.units().find(u => u.id === this.producto().unidadBaseId));
  readonly baseName = computed(() => this.baseUnit()?.nombre ?? this.ui.BASE_FALLBACK);
  readonly mhOptions = computed(() => (this.mh()?.catalogo ?? []).map(u => ({ value: u.codigo, label: `${u.codigo} · ${u.nombre}` })));
  readonly rows = computed<PresentationRow[]>(() => {
    const names = new Map(this.mhOptions().map(o => [o.value, o.label]));
    return this.items().map(p => ({
      ...p,
      equivalence: this.ui.EQUIVALENCE(p.nombre, formatQuantity(p.factor), this.baseName()),
      mhLabel: names.get(p.codigoMh) ?? String(p.codigoMh),
    }));
  });
  readonly preview = computed(() => {
    const { name, factor } = this.typed();
    return name.trim() && factor ? this.ui.EQUIVALENCE(name.trim(), formatQuantity(factor), this.baseName()) : null;
  });

  private readonly integerWhenCounted = (control: AbstractControl<number | null>): ValidationErrors | null =>
    this.baseUnit()?.decimales === 0 && control.value != null && !Number.isInteger(control.value) ? { integer: true } : null;

  readonly form = new FormGroup({
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    factor: new FormControl<number | null>(null, [Validators.required, Validators.min(0.000001), c => this.integerWhenCounted(c)]),
    codigoBarras: new FormControl('', { nonNullable: true }),
    codigoMh: new FormControl<number | null>(null),
    paraCompra: new FormControl(true, { nonNullable: true }),
    paraVenta: new FormControl(true, { nonNullable: true }),
  });

  private idempotencyKey: string = crypto.randomUUID();
  private lastSubmitted = '';

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const { nombre, factor } = this.form.getRawValue();
      this.typed.set({ name: nombre, factor });
    });
    effect(() => {
      this.producto();
      untracked(() => { this.reset(); this.items.set([]); this.load(); });
    });
    this.mhService.unidades().pipe(takeUntilDestroyed()).subscribe({
      next: data => this.mh.set(data),
      error: () => this.mh.set(null),
    });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.listar(this.producto().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.items.set(list); this.loading.set(false); },
      error: (err: ApiError) => { this.loading.set(false); this.loadError.set(this.describe(err, this.ui.LOAD_ERROR)); },
    });
  }

  edit(presentation: PresentacionResponse): void {
    this.editing.set(presentation);
    this.saveError.set(null);
    this.form.setValue({
      nombre: presentation.nombre, factor: presentation.factor, codigoBarras: presentation.codigoBarras ?? '',
      codigoMh: presentation.codigoMh, paraCompra: presentation.paraCompra, paraVenta: presentation.paraVenta,
    });
    this.form.controls.factor.disable();
  }

  reset(): void {
    this.editing.set(null);
    this.saveError.set(null);
    this.form.controls.factor.enable();
    this.form.reset();
    this.idempotencyKey = crypto.randomUUID();
    this.lastSubmitted = '';
  }

  save(): void {
    this.saveError.set(null);
    if (this.form.invalid) { this.form.markAllAsTouched(); focusFirstError(this.injector); return; }
    const raw = this.form.getRawValue();
    const request: PresentacionRequest = {
      nombre: raw.nombre.trim(), factor: raw.factor!, codigoBarras: raw.codigoBarras.trim() || null,
      paraCompra: raw.paraCompra, paraVenta: raw.paraVenta, codigoMh: raw.codigoMh,
    };
    const current = this.editing();
    const serialized = JSON.stringify(request);
    if (!current && this.lastSubmitted && serialized !== this.lastSubmitted) { this.idempotencyKey = crypto.randomUUID(); }
    this.lastSubmitted = serialized;
    this.saving.set(true);
    const call$ = current
      ? this.service.actualizar(current, request)
      : this.service.crear(this.producto().id, request, this.idempotencyKey);
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
        this.reset();
        this.load();
      },
      error: (err: ApiError) => { if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector); this.saving.set(false); this.saveError.set(this.describe(err, this.ui.SAVE_ERROR)); },
    });
  }

  toggle(presentation: PresentacionResponse): void {
    this.saveError.set(null);
    this.service.cambiarEstado(presentation, !presentation.activo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: presentation.activo ? this.ui.DEACTIVATED : this.ui.REACTIVATED });
        this.reset();
        this.load();
      },
      error: (err: ApiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.toast.add({ severity: 'error', summary: this.ui.SAVE_ERROR, detail: this.describe(err, '') });
        this.load();
      },
    });
  }

  private describe(err: ApiError, fallback: string): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    return serverMessage(err) ?? err.userMessage ?? fallback;
  }
}
