import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { switchMap } from 'rxjs';
import { COMPRAS_UI, REPOSICION_UI } from '@core/constants';
import { ParametroReposicion, ParametroReposicionRequest } from '@core/models';
import { CategoriaService, ReposicionService, ScopeOptionsService, SessionService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, serverDetail } from '../ordenes/orden-utils';

type Scope = 'GENERAL' | 'CATEGORIA' | 'PRODUCTO';
type Exclude = 'HEREDA' | 'NO' | 'SI';

@Component({
  selector: 'app-reposicion-parametros-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, InputNumberModule, MessageModule, ProgressSpinnerModule,
    SelectModule, TableModule, FormFieldComponent, ProductoLabelComponent, ProductoPickerComponent, TerceroLabelComponent,
    TerceroPickerComponent],
  template: `
    <p-confirmDialog />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button [label]="back" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/reposicion" />
    </div>
    <section class="surface-panel">
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (loadFailed()) {
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      } @else if (rows().length) {
        <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ listUi.WAREHOUSE }}</th><th>{{ ui.SCOPE }}</th><th class="num">{{ ui.HISTORY }}</th>
              <th class="num">{{ ui.SAFETY }}</th><th class="num">{{ ui.COVERAGE }}</th><th class="num">{{ ui.LEAD }}</th>
              <th>{{ ui.SUPPLIER }}</th><th>{{ ui.EXCLUDE }}</th>
              @if (canEdit) { <th>{{ common.ACTIONS }}</th> }
            </tr>
          </ng-template>
          <ng-template #body let-row let-index="rowIndex">
            <tr>
              <td>{{ warehouseName(row.bodegaId) }}</td>
              <td>
                @if (row.productoId !== null) { <app-producto-label [id]="row.productoId" /> }
                @else if (row.categoriaId !== null) { {{ categoryName(row.categoriaId) }} }
                @else { {{ ui.SCOPES.GENERAL }} }
              </td>
              <td class="num">{{ row.diasHistoria ?? ui.INHERITED }}</td>
              <td class="num">{{ row.diasSeguridad ?? ui.INHERITED }}</td>
              <td class="num">{{ row.diasCobertura ?? ui.INHERITED }}</td>
              <td class="num">{{ row.plazoDias ?? ui.INHERITED }}</td>
              <td>
                @if (row.proveedorId !== null) { <app-tercero-label [id]="row.proveedorId" /> }
                @else { {{ ui.INHERITED }} }
              </td>
              <td>{{ row.excluir === null ? ui.INHERITED : row.excluir ? ui.EXCLUDE_OPTIONS.SI : ui.EXCLUDE_OPTIONS.NO }}</td>
              @if (canEdit) {
                <td class="buttons">
                  <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" [ariaLabel]="ui.EDIT_ARIA(index + 1)" (onClick)="edit(row)" />
                  <p-button icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true" [ariaLabel]="ui.DELETE_ARIA(index + 1)"
                    (onClick)="remove(row)" />
                </td>
              }
            </tr>
          </ng-template>
        </p-table>
      } @else {
        <p class="muted">{{ ui.EMPTY }}</p>
      }
    </section>

    @if (canEdit && !loading() && !loadFailed()) {
      <section class="surface-panel editor">
        <h2>{{ editing() ? ui.EDIT : ui.NEW }}</h2>
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="form-grid form-grid--2">
            <app-form-field [label]="listUi.WAREHOUSE" for="rpp-bodega" [error]="errors.of('bodegaId')">
              <p-select inputId="rpp-bodega" formControlName="bodegaId" [options]="warehouses()" optionLabel="label" optionValue="id"
                [showClear]="true" [placeholder]="ui.ALL_WAREHOUSES" />
            </app-form-field>
            <app-form-field [label]="ui.SCOPE" for="rpp-alcance">
              <p-select inputId="rpp-alcance" formControlName="alcance" [options]="scopes" optionLabel="label" optionValue="value" />
            </app-form-field>
            @if (scope() === 'CATEGORIA') {
              <app-form-field [label]="ui.CATEGORY" for="rpp-categoria" [control]="form.controls.categoriaId"
                [error]="errors.of('categoriaId')" [messages]="{ required: ui.REQUIRED }">
                <p-select inputId="rpp-categoria" formControlName="categoriaId" [options]="categories()" optionLabel="label"
                  optionValue="id" [filter]="true" filterBy="label" />
              </app-form-field>
            }
            @if (scope() === 'PRODUCTO') {
              <app-form-field [label]="listUi.PRODUCT" for="rpp-producto" [control]="form.controls.productoId"
                [error]="errors.of('productoId')" [messages]="{ required: ui.REQUIRED }">
                <app-producto-picker inputId="rpp-producto" formControlName="productoId" />
              </app-form-field>
            }
            @for (field of dayFields; track field.name) {
              <app-form-field [label]="field.label" [for]="'rpp-' + field.name" [control]="form.controls[field.name]"
                [error]="errors.of(field.name)" [hint]="field.hint" [messages]="{ min: ui.RANGE, max: ui.RANGE }">
                <p-inputNumber [inputId]="'rpp-' + field.name" [formControlName]="field.name" [useGrouping]="false" />
              </app-form-field>
            }
            <app-form-field [label]="ui.SUPPLIER" for="rpp-proveedor" [hint]="ui.INHERIT_HINT" [error]="errors.of('proveedorId')">
              <app-tercero-picker inputId="rpp-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
            </app-form-field>
            <app-form-field [label]="ui.EXCLUDE" for="rpp-excluir" [error]="errors.of('excluir')">
              <p-select inputId="rpp-excluir" formControlName="excluir" [options]="excludeOptions" optionLabel="label" optionValue="value" />
            </app-form-field>
          </div>
          <div class="actions">
            @if (editing()) { <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="reset()" /> }
            <p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" />
          </div>
        </form>
      </section>
    }
  `,
  styles: `
    .editor { margin-top: 1rem; }
    h2 { margin-top: 0; font-size: 1.15rem; }
    .actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 1rem; }
    .buttons { white-space: nowrap; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ReposicionParametrosPageComponent {
  private readonly api = inject(ReposicionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly listUi = REPOSICION_UI;
  readonly ui = REPOSICION_UI.PARAMS;
  readonly back = REPOSICION_UI.BACK;
  readonly common = COMPRAS_UI.COMMON;
  readonly canEdit = inject(SessionService).can('compras.reposicion.configurar');

  readonly scopes = (Object.keys(REPOSICION_UI.PARAMS.SCOPES) as Scope[])
    .map(value => ({ value, label: REPOSICION_UI.PARAMS.SCOPES[value] }));
  readonly excludeOptions = (Object.keys(REPOSICION_UI.PARAMS.EXCLUDE_OPTIONS) as Exclude[])
    .map(value => ({ value, label: REPOSICION_UI.PARAMS.EXCLUDE_OPTIONS[value] }));
  readonly dayFields = [
    { name: 'diasHistoria', label: this.ui.HISTORY, hint: this.ui.DEFAULT_HINT(90) },
    { name: 'diasSeguridad', label: this.ui.SAFETY, hint: this.ui.DEFAULT_HINT(7) },
    { name: 'diasCobertura', label: this.ui.COVERAGE, hint: this.ui.DEFAULT_HINT(30) },
    { name: 'plazoDias', label: this.ui.LEAD, hint: this.ui.INHERIT_HINT },
  ] as const;

  readonly form = new FormGroup({
    bodegaId: new FormControl<number | null>(null),
    alcance: new FormControl<Scope>('GENERAL', { nonNullable: true }),
    categoriaId: new FormControl<number | null>(null),
    productoId: new FormControl<number | null>(null),
    diasHistoria: new FormControl<number | null>(null, [Validators.min(7), Validators.max(365)]),
    diasSeguridad: new FormControl<number | null>(null, [Validators.min(0), Validators.max(365)]),
    diasCobertura: new FormControl<number | null>(null, [Validators.min(1), Validators.max(365)]),
    plazoDias: new FormControl<number | null>(null, [Validators.min(0), Validators.max(365)]),
    proveedorId: new FormControl<number | null>(null),
    excluir: new FormControl<Exclude>('HEREDA', { nonNullable: true }),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly scope = toSignal(this.form.controls.alcance.valueChanges, { initialValue: 'GENERAL' as Scope });

  readonly rows = signal<ParametroReposicion[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  private readonly editedId = signal<number | null>(null);
  readonly editing = computed(() => this.editedId() !== null);
  readonly warehouses = signal<{ id: number; label: string }[]>([]);
  readonly categories = signal<{ id: number; label: string }[]>([]);

  constructor() {
    this.form.controls.alcance.valueChanges.pipe(takeUntilDestroyed()).subscribe(scope => this.requireScope(scope));
    inject(ScopeOptionsService).warehouses(null).pipe(takeUntilDestroyed()).subscribe({
      next: list => this.warehouses.set(warehouseOptions(list)),
      error: () => this.error.set(this.listUi.WAREHOUSES_ERROR),
    });
    inject(CategoriaService).listar().pipe(takeUntilDestroyed()).subscribe({
      next: list => this.categories.set(list.map(c => ({ id: c.id, label: c.ruta }))),
      error: () => this.error.set(this.ui.CATEGORIES_ERROR),
    });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.error.set(null);
    this.api.parametros().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  warehouseName(id: number | null): string {
    if (id === null) return this.ui.ALL_WAREHOUSES;
    return this.warehouses().find(w => w.id === id)?.label ?? this.ui.UNKNOWN_WAREHOUSE;
  }

  categoryName(id: number): string {
    return this.categories().find(c => c.id === id)?.label ?? this.ui.UNKNOWN_CATEGORY;
  }

  edit(row: ParametroReposicion): void {
    this.errors.clear();
    this.notice.set(null);
    this.editedId.set(row.id);
    this.form.setValue({
      bodegaId: row.bodegaId,
      alcance: row.productoId !== null ? 'PRODUCTO' : row.categoriaId !== null ? 'CATEGORIA' : 'GENERAL',
      categoriaId: row.categoriaId, productoId: row.productoId,
      diasHistoria: row.diasHistoria, diasSeguridad: row.diasSeguridad, diasCobertura: row.diasCobertura, plazoDias: row.plazoDias,
      proveedorId: row.proveedorId, excluir: row.excluir === null ? 'HEREDA' : row.excluir ? 'SI' : 'NO',
    });
  }

  reset(): void {
    this.editedId.set(null);
    this.errors.clear();
    this.form.reset();
  }

  request(): ParametroReposicionRequest {
    const v = this.form.getRawValue();
    const body: ParametroReposicionRequest = {};
    if (v.bodegaId !== null) body.bodegaId = v.bodegaId;
    if (v.alcance === 'CATEGORIA') body.categoriaId = v.categoriaId!;
    if (v.alcance === 'PRODUCTO') body.productoId = v.productoId!;
    for (const name of ['diasHistoria', 'diasSeguridad', 'diasCobertura', 'plazoDias', 'proveedorId'] as const) {
      if (v[name] !== null) body[name] = v[name]!;
    }
    if (v.excluir !== 'HEREDA') body.excluir = v.excluir === 'SI';
    return body;
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.notice.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const request = this.request();
    // Saving replaces the record of the same scope; moving an edited one to another scope must drop the old one.
    const previous = this.rows().find(r => r.id === this.editedId());
    const moved = previous && (previous.bodegaId !== (request.bodegaId ?? null)
      || previous.categoriaId !== (request.categoriaId ?? null) || previous.productoId !== (request.productoId ?? null));
    this.saving.set(true);
    const save = this.api.guardarParametro(request);
    const command = moved ? save.pipe(switchMap(() => this.api.borrarParametro(previous.id)),
      switchMap(() => this.api.parametros())) : save;
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.saving.set(false);
        this.rows.set(rows);
        this.reset();
        this.notice.set(this.ui.SAVED);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (this.errors.show(err)) focusFirstError(this.injector);
        else this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  remove(row: ParametroReposicion): void {
    this.confirm.confirm({
      header: this.ui.DELETE, message: this.ui.DELETE_CONFIRM, icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.DELETE, rejectLabel: this.common.CANCEL,
      accept: () => {
        this.error.set(null);
        this.notice.set(null);
        this.api.borrarParametro(row.id).pipe(switchMap(() => this.api.parametros()), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: rows => {
              this.rows.set(rows);
              if (this.editedId() === row.id) this.reset();
              this.notice.set(this.ui.DELETED);
            },
            error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.SAVE_ERROR),
          });
      },
    });
  }

  private requireScope(scope: Scope): void {
    const { categoriaId, productoId } = this.form.controls;
    categoriaId.setValidators(scope === 'CATEGORIA' ? Validators.required : null);
    productoId.setValidators(scope === 'PRODUCTO' ? Validators.required : null);
    categoriaId.updateValueAndValidity();
    productoId.updateValueAndValidity();
  }
}
