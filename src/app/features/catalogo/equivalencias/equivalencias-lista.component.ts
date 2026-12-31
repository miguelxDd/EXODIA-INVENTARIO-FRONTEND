import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { Subject, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { EquivalenciaUnidadResponse, OperacionEquivalencia, ProductoResponse, UnidadResponse } from '@core/models';
import { EquivalenciaUnidadService, UnidadService } from '@core/services';
import { forbiddenText, serverMessage } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { ruleSentence, samePair, unitName } from './equivalencia-rule';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type ApiError = HttpErrorResponse & { userMessage?: string };

interface RuleRow {
  rule: EquivalenciaUnidadResponse;
  sentence: string;
  units: string;
  scope: string;
  overridden: boolean;
  editable: boolean;
}

const distinctUnits = (group: AbstractControl): ValidationErrors | null => {
  const { unidadOrigenId, unidadDestinoId } = group.value as { unidadOrigenId?: number; unidadDestinoId?: number };
  return unidadOrigenId != null && unidadOrigenId === unidadDestinoId ? { sameUnit: true } : null;
};

/** Rules of one product (plus the company ones that apply to it) or, without product, of the whole company. */
@Component({
  selector: 'app-equivalencias-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule, MessageModule, SelectModule, SelectButtonModule,
    TableModule, TagModule, TooltipModule, FormFieldComponent,
  ],
  template: `
    @if (producto()) {
      <p class="muted">{{ ui.PRODUCT_INTRO }}
        <a class="link" routerLink="/catalogo/equivalencias">{{ ui.MANAGE_COMPANY }}</a>
      </p>
    }

    @if (loadError()) {
      <p-message severity="error" [text]="loadError()!" />
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
    } @else {
      <p-table [value]="rows()" [loading]="loading()" [rowHover]="true" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.RULE }}</th><th class="wide-only">{{ ui.COLUMNS.UNITS }}</th>
            @if (producto()) { <th class="wide-only">{{ ui.COLUMNS.SCOPE }}</th> }
            <th class="wide-only">{{ ui.COLUMNS.STATUS }}</th>
            @if (canWrite()) { <th class="actions-col"><span class="sr-only">{{ common.ACTIONS }}</span></th> }
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>
              <strong>{{ row.sentence }}</strong>
              <span class="narrow-only muted">{{ row.units }}</span>
              <span class="narrow-only tags">
                @if (producto()) { <p-tag [value]="row.scope" [severity]="row.editable ? 'info' : 'secondary'" /> }
                @if (row.overridden) { <p-tag [value]="ui.OVERRIDDEN" severity="warn" /> }
                @if (!row.rule.activo) { <p-tag [value]="common.INACTIVE" severity="secondary" /> }
              </span>
            </td>
            <td class="wide-only">{{ row.units }}</td>
            @if (producto()) {
              <td class="wide-only">
                <p-tag [value]="row.scope" [severity]="row.editable ? 'info' : 'secondary'" />
                @if (row.overridden) { <p-tag class="over" [value]="ui.OVERRIDDEN" severity="warn" /> }
              </td>
            }
            <td class="wide-only">
              <p-tag [value]="row.rule.activo ? common.ACTIVE : common.INACTIVE" [severity]="row.rule.activo ? 'success' : 'secondary'" />
            </td>
            @if (canWrite()) {
              <td class="actions-col">
                @if (row.editable) {
                  <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                    [pTooltip]="common.EDIT" [ariaLabel]="ui.EDIT(row.sentence)" (onClick)="edit(row.rule)" />
                  <p-button [icon]="row.rule.activo ? 'pi pi-ban' : 'pi pi-replay'" [text]="true" [rounded]="true"
                    [severity]="row.rule.activo ? 'danger' : 'success'" [pTooltip]="row.rule.activo ? common.DEACTIVATE : common.REACTIVATE"
                    [ariaLabel]="row.rule.activo ? ui.DEACTIVATE(row.sentence) : ui.REACTIVATE(row.sentence)" (onClick)="confirmToggle(row)" />
                }
              </td>
            }
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="5" class="empty-msg">{{ producto() ? ui.PRODUCT_EMPTY : ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>
    }

    @if (canWrite() && !loadError()) {
      <form class="form rule-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h3>{{ editing() ? ui.EDIT_TITLE : ui.ADD_TITLE }}</h3>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" /> }
        <div class="form-grid">
          <app-form-field [error]="fieldErrors.of('unidadOrigenId')" [label]="ui.FIELDS.FROM" for="rule-from" [control]="form.controls.unidadOrigenId"
            [hint]="editing() ? ui.UNITS_LOCKED : null">
            <p-select inputId="rule-from" formControlName="unidadOrigenId" [options]="unitOptions()" optionLabel="label"
              optionValue="value" [filter]="true" [placeholder]="ui.PLACEHOLDER" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.FIELDS.TO" for="rule-to" [control]="form.controls.unidadDestinoId"
            [error]="fieldErrors.of('unidadDestinoId') ?? (sameUnit() ? ui.SAME_UNIT : null)">
            <p-select inputId="rule-to" formControlName="unidadDestinoId" [options]="unitOptions()" optionLabel="label"
              optionValue="value" [filter]="true" [placeholder]="ui.PLACEHOLDER" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('operacion')" [label]="ui.FIELDS.OPERATION" for="rule-operation" [hint]="ui.OPERATION_HINT[operation()]">
            <p-selectButton id="rule-operation" formControlName="operacion" [options]="operations" optionLabel="label"
              optionValue="value" [allowEmpty]="false" [ariaLabel]="ui.FIELDS.OPERATION" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('factor')" [label]="ui.FIELDS.FACTOR" for="rule-factor" [control]="form.controls.factor" [hint]="ui.FACTOR_HINT">
            <p-inputnumber inputId="rule-factor" formControlName="factor" [min]="0" [maxFractionDigits]="6" locale="en-US" />
          </app-form-field>
        </div>
        <p class="preview" role="status">{{ preview() }}</p>
        <div class="actions">
          @if (editing()) { <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="reset()" /> }
          <p-button type="submit" [label]="editing() ? common.SAVE : ui.ADD" icon="pi pi-check" [loading]="saving()" />
        </div>
      </form>
    }
  `,
  styles: `
    :host { display: block; }
    .rule-form { margin-top: 1.5rem; }
    .rule-form h3 { margin: 0 0 0.75rem; font-size: 1rem; }
    .preview { font-weight: 600; min-height: 1.5rem; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
    .actions-col { width: 6rem; text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
    .link { color: var(--p-primary-color); }
    .over { margin-left: 0.25rem; }
    .narrow-only { display: none; }
    .tags { gap: 0.25rem; flex-wrap: wrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    @media (max-width: 640px) {
      .narrow-only { display: block; }
      .tags { display: flex; }
      .wide-only { display: none; }
    }
  `,
})
export class EquivalenciasListaComponent {
  private readonly service = inject(EquivalenciaUnidadService);
  private readonly unitService = inject(UnidadService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly producto = input<ProductoResponse | null>(null);
  readonly canWrite = input(false);

  readonly ui = CATALOGO_UI.EQUIVALENCES;
  readonly common = CATALOGO_UI.COMMON;
  readonly operations = (['MULTIPLICAR', 'DIVIDIR'] as const)
    .map(value => ({ value, label: CATALOGO_UI.EQUIVALENCES.OPERATIONS[value] }));

  private readonly units = signal<UnidadResponse[]>([]);
  private readonly items = signal<EquivalenciaUnidadResponse[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editing = signal<EquivalenciaUnidadResponse | null>(null);

  readonly form = new FormGroup({
    unidadOrigenId: new FormControl<number | null>(null, Validators.required),
    unidadDestinoId: new FormControl<number | null>(null, Validators.required),
    operacion: new FormControl<OperacionEquivalencia>('MULTIPLICAR', { nonNullable: true }),
    factor: new FormControl<number | null>(null, [Validators.required, Validators.min(0.000001)]),
  }, { validators: distinctUnits });

  private readonly value = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() });
  private readonly unitsById = computed(() => new Map(this.units().map(u => [u.id, u])));
  readonly unitOptions = computed(() => {
    const current = this.editing();
    return this.units()
      .filter(u => u.activo || u.id === current?.unidadOrigenId || u.id === current?.unidadDestinoId)
      .map(u => ({ value: u.id, label: unitName(u) }));
  });
  readonly operation = computed(() => this.value().operacion);
  readonly sameUnit = computed(() => {
    const { unidadOrigenId, unidadDestinoId } = this.value();
    return unidadOrigenId != null && unidadOrigenId === unidadDestinoId;
  });
  readonly preview = computed(() => {
    const { unidadOrigenId, unidadDestinoId, factor, operacion } = this.value();
    const origin = this.unitsById().get(unidadOrigenId!);
    const target = this.unitsById().get(unidadDestinoId!);
    return origin && target && origin !== target && factor ? ruleSentence(origin, target, factor, operacion) : '';
  });

  readonly rows = computed<RuleRow[]>(() => {
    const product = this.producto();
    const own = this.items().filter(r => r.productoId != null);
    return this.items()
      // An inactive company rule does not apply to the product.
      .filter(r => !product || r.productoId != null || r.activo)
      .sort((a, b) => Number(a.productoId == null) - Number(b.productoId == null) || Number(b.activo) - Number(a.activo) || a.id - b.id)
      .map(rule => ({
        rule,
        sentence: this.sentence(rule),
        units: `${this.label(rule.unidadOrigenId)} → ${this.label(rule.unidadDestinoId)}`,
        scope: rule.productoId == null ? this.ui.COMPANY : this.ui.OWN,
        overridden: rule.productoId == null && own.some(o => o.activo && samePair(o, rule)),
        editable: !product || rule.productoId != null,
      }));
  });

  private idempotencyKey: string = crypto.randomUUID();
  private lastSubmitted = '';
  private readonly requests = new Subject<void>();

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.requests.pipe(
      tap(() => { this.loading.set(true); this.loadError.set(null); }),
      switchMap(() => this.fetch().pipe(catchError((err: ApiError) => {
        this.loadError.set(this.describe(err, this.ui.LOAD_ERROR));
        return of({ units: [] as UnidadResponse[], rules: [] as EquivalenciaUnidadResponse[] });
      }))),
      takeUntilDestroyed(),
    ).subscribe(({ units, rules }) => {
      this.units.set(units);
      this.items.set(rules);
      this.loading.set(false);
    });
    effect(() => {
      this.producto();
      untracked(() => { this.reset(); this.items.set([]); this.load(); });
    });
  }

  load(): void { this.requests.next(); }

  edit(rule: EquivalenciaUnidadResponse): void {
    this.editing.set(rule);
    this.saveError.set(null);
    this.form.setValue({
      unidadOrigenId: rule.unidadOrigenId, unidadDestinoId: rule.unidadDestinoId,
      operacion: rule.operacion, factor: rule.factor,
    });
    this.form.controls.unidadOrigenId.disable();
    this.form.controls.unidadDestinoId.disable();
  }

  reset(): void {
    this.editing.set(null);
    this.saveError.set(null);
    this.form.controls.unidadOrigenId.enable();
    this.form.controls.unidadDestinoId.enable();
    this.form.reset();
    this.idempotencyKey = crypto.randomUUID();
    this.lastSubmitted = '';
  }

  save(): void {
    this.saveError.set(null);
    if (this.form.invalid) { this.form.markAllAsTouched(); focusFirstError(this.injector); return; }
    const raw = this.form.getRawValue();
    const request = {
      productoId: this.producto()?.id,
      unidadOrigenId: raw.unidadOrigenId!, unidadDestinoId: raw.unidadDestinoId!,
      factor: raw.factor!, operacion: raw.operacion,
    };
    const current = this.editing();
    const serialized = JSON.stringify(request);
    if (!current && this.lastSubmitted && serialized !== this.lastSubmitted) { this.idempotencyKey = crypto.randomUUID(); }
    this.lastSubmitted = serialized;
    this.saving.set(true);
    const call$ = current
      ? this.service.actualizar(current, request.factor, request.operacion)
      : this.service.crear(request, this.idempotencyKey);
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: current ? this.ui.UPDATED : this.ui.CREATED });
        this.reset();
        this.load();
      },
      error: (err: ApiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        const message = this.describe(err, this.ui.SAVE_ERROR);
        // A stale version only clears by reading the rule again.
        if (current && err.status === 409 && /versi[oó]n/i.test(message)) {
          this.reset();
          this.saveError.set(`${message}. ${this.ui.RELOADED}`);
          this.load();
          return;
        }
        this.saveError.set(message);
      },
    });
  }

  confirmToggle(row: RuleRow): void {
    if (!row.rule.activo) { this.toggle(row.rule); return; }
    this.confirm.confirm({
      header: this.common.DEACTIVATE,
      message: this.ui.CONFIRM_DEACTIVATE(row.sentence),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.common.DEACTIVATE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.toggle(row.rule),
    });
  }

  toggle(rule: EquivalenciaUnidadResponse): void {
    this.saveError.set(null);
    this.service.cambiarEstado(rule, !rule.activo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: rule.activo ? this.ui.DEACTIVATED : this.ui.REACTIVATED });
        this.reset();
        this.load();
      },
      error: (err: ApiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.toast.add({ severity: 'error', summary: this.ui.STATE_ERROR, detail: this.describe(err, ''), life: 10000 });
        this.reset();
        this.load();
      },
    });
  }

  private fetch() {
    const productoId = this.producto()?.id;
    return forkJoin({
      // Inactive units are still named by old rules.
      units: forkJoin([this.unitService.listar(), this.unitService.listar({ activo: false })])
        .pipe(map(([active, inactive]) => [...active, ...inactive])),
      rules: productoId == null
        ? this.service.listar({ generales: true })
        : forkJoin([this.service.listar({ productoId }), this.service.listar({ generales: true })])
          .pipe(map(([own, company]) => [...own, ...company])),
    });
  }

  private label(unitId: number): string {
    const unit = this.unitsById().get(unitId);
    return unit ? unitName(unit) : this.ui.UNIT_UNAVAILABLE;
  }

  private sentence(rule: EquivalenciaUnidadResponse): string {
    const origin = this.unitsById().get(rule.unidadOrigenId);
    const target = this.unitsById().get(rule.unidadDestinoId);
    return origin && target ? ruleSentence(origin, target, rule.factor, rule.operacion) : this.ui.UNIT_UNAVAILABLE;
  }

  private describe(err: ApiError, fallback: string): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    return serverMessage(err) ?? err.userMessage ?? fallback;
  }
}
