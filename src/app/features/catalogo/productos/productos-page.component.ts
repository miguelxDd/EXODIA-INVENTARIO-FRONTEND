import { ActivatedRoute } from '@angular/router';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { LabelSource, ProductoRequest, ProductoResponse, TratamientoIva, UnidadResponse } from '@core/models';
import { ProductoService, SessionService, UnidadService } from '@core/services';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { barcodeValidator, normalizeBarcode } from './barcode-format';

const PAGE_SIZE = 20;
const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,24}$/;

type ProductoForm = FormGroup<{
  sku: FormControl<string>;
  nombre: FormControl<string>;
  unidadBaseId: FormControl<number | null>;
  manejaLote: FormControl<boolean>;
  manejaVencimiento: FormControl<boolean>;
  tratamientoIva: FormControl<TratamientoIva>;
  codigoBarras: FormControl<string>;
}>;

@Component({
  selector: 'app-productos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [
    ReactiveFormsModule, TableModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DialogModule,
    InputTextModule, MessageModule, SelectModule, SelectButtonModule, TagModule, ToastModule, TooltipModule,
    ScanInputDirective, LabelPreviewDialogComponent,
  ],
  template: `
    <p-toast />
    <app-label-preview-dialog [(visible)]="labelVisible" [title]="labelTitle()" [source]="labelSource()" />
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
      <div class="note"><p-message severity="info" [text]="common.READ_ONLY_NOTE" /></div>
    }

    <div class="page-toolbar">
      <input pInputText type="search" [formControl]="search" [placeholder]="ui.SEARCH_PLACEHOLDER"
        [attr.aria-label]="common.SEARCH" class="search-input" />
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
          <th>{{ ui.COLUMNS.SKU }}</th>
          <th>{{ ui.COLUMNS.NAME }}</th>
          <th>{{ ui.COLUMNS.BARCODE }}</th>
          <th>{{ ui.COLUMNS.UNIT }}</th>
          <th>{{ ui.COLUMNS.LOT }}</th>
          <th>{{ ui.COLUMNS.EXPIRY }}</th>
          <th>{{ ui.COLUMNS.IVA }}</th>
          <th>{{ ui.COLUMNS.STATUS }}</th>
          <th class="actions-col" pFrozenColumn alignFrozen="right" [frozen]="true"><span class="sr-only">{{ common.ACTIONS }}</span></th>
        </tr>
      </ng-template>
      <ng-template #body let-p>
        <tr>
          <td><code>{{ p.sku }}</code></td>
          <td>{{ p.nombre }}</td>
          <td>@if (p.codigoBarras) { <code>{{ p.codigoBarras }}</code> } @else { — }</td>
          <td>{{ unitLabel(p.unidadBaseId) }}</td>
          <td>{{ p.manejaLote ? common.YES : common.NO }}</td>
          <td>{{ p.manejaVencimiento ? common.YES : common.NO }}</td>
          <td>{{ ivaLabel(p.tratamientoIva) }}</td>
          <td><p-tag [value]="p.activo ? common.ACTIVE : common.INACTIVE" [severity]="p.activo ? 'success' : 'secondary'" /></td>
          <td class="actions-col" pFrozenColumn alignFrozen="right" [frozen]="true">
            <p-button icon="pi pi-tag" [text]="true" [rounded]="true" severity="secondary"
              [pTooltip]="ui.LABEL.ACTION" [ariaLabel]="ui.LABEL.ACTION" (onClick)="openLabel(p)" />
            @if (canWrite()) {
              <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                [pTooltip]="common.EDIT" [ariaLabel]="common.EDIT" (onClick)="openEdit(p)" />
              <p-button [icon]="p.activo ? 'pi pi-ban' : 'pi pi-replay'" [text]="true" [rounded]="true"
                [severity]="p.activo ? 'danger' : 'success'"
                [pTooltip]="p.activo ? common.DEACTIVATE : common.REACTIVATE"
                [ariaLabel]="p.activo ? common.DEACTIVATE : common.REACTIVATE" (onClick)="confirmToggle(p)" />
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="9" class="empty-msg">
          @if (!loadError()) {
            <strong>{{ ui.EMPTY }}</strong><br />{{ ui.EMPTY_HINT }}
          }
        </td></tr>
      </ng-template>
    </p-table>

    <p-dialog [header]="editing() ? ui.EDIT_TITLE : ui.NEW_TITLE" [visible]="dialogVisible()" (visibleChange)="dialogVisible.set($event)" [modal]="true"
      [style]="{ width: 'min(640px, 94vw)' }" (onHide)="closeDialog()">
      <form class="form-grid" [formGroup]="form" (ngSubmit)="save()" id="producto-form">
        @if (saveError()) {
          <div class="full-row"><p-message severity="error" [text]="saveError()!" /></div>
        }
        @if (unitsError()) {
          <div class="full-row"><p-message severity="warn" [text]="ui.UNITS_ERROR" /></div>
        }
        <div class="form-field">
          <label for="prod-sku">{{ ui.FIELDS.SKU }}</label>
          <input id="prod-sku" pInputText formControlName="sku" maxlength="25" aria-describedby="prod-sku-hint" />
          <small id="prod-sku-hint">{{ ui.SKU_HINT }}</small>
          @if (invalid('sku')) { <small class="field-error">{{ skuError() }}</small> }
        </div>
        <div class="form-field">
          <label for="prod-nombre">{{ ui.FIELDS.NAME }}</label>
          <input id="prod-nombre" pInputText formControlName="nombre" maxlength="250" />
          @if (invalid('nombre')) { <small class="field-error">{{ common.REQUIRED }}</small> }
        </div>
        <div class="form-field">
          <label for="prod-barcode">{{ ui.FIELDS.BARCODE }}</label>
          <input id="prod-barcode" pInputText formControlName="codigoBarras" maxlength="48" inputmode="text"
            autocomplete="off" scanInput (scanned)="form.controls.codigoBarras.setValue($event)"
            aria-describedby="prod-barcode-hint" />
          <small id="prod-barcode-hint">{{ ui.BARCODE_HINT }}</small>
          @if (invalid('codigoBarras')) { <small class="field-error">{{ barcodeError() }}</small> }
        </div>
        <div class="form-field">
          <label for="prod-unidad">{{ ui.FIELDS.UNIT }}</label>
          <p-select inputId="prod-unidad" [options]="units()" formControlName="unidadBaseId" optionLabel="label"
            optionValue="id" [filter]="true" appendTo="body" [style]="{ width: '100%' }" />
          @if (editing()) { <small>{{ ui.UNIT_LOCKED }}</small> }
          @if (invalid('unidadBaseId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
        </div>
        <div class="form-field">
          <label for="prod-iva">{{ ui.FIELDS.IVA }}</label>
          <p-select inputId="prod-iva" [options]="ivaOptions" formControlName="tratamientoIva" optionLabel="label"
            optionValue="value" appendTo="body" [style]="{ width: '100%' }" />
        </div>
        <div class="form-field check-field">
          <div class="check-row"><p-checkbox inputId="prod-lote" formControlName="manejaLote" [binary]="true" /><label for="prod-lote">{{ ui.FIELDS.LOT }}</label></div>
        </div>
        <div class="form-field check-field">
          <div class="check-row"><p-checkbox inputId="prod-venc" formControlName="manejaVencimiento" [binary]="true" /><label for="prod-venc">{{ ui.FIELDS.EXPIRY }}</label></div>
        </div>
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
    .check-row { display: flex; align-items: center; gap: 0.5rem; }
    .check-field { justify-content: flex-end; }
    .note { margin-bottom: 1rem; }
    .full-row { grid-column: 1 / -1; }
  `,
})
export class ProductosPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly productos = inject(ProductoService);
  private readonly unidades = inject(UnidadService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly session = inject(SessionService);

  readonly ui = CATALOGO_UI.PRODUCTS;
  readonly common = CATALOGO_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly ivaOptions = [...CATALOGO_UI.PRODUCTS.IVA];
  readonly statusOptions = [
    { label: CATALOGO_UI.COMMON.STATUS_ACTIVE, value: true },
    { label: CATALOGO_UI.COMMON.STATUS_INACTIVE, value: false },
  ];

  readonly canWrite = computed(() => this.session.isAdmin());
  readonly items = signal<ProductoResponse[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly units = signal<(UnidadResponse & { label: string })[]>([]);
  readonly unitsError = signal(false);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editing = signal<ProductoResponse | null>(null);
  readonly submitted = signal(false);
  private readonly unitNames = computed(() => new Map(this.units().map(u => [u.id, u.label])));

  readonly dialogVisible = signal(false);
  readonly labelVisible = signal(false);
  readonly labelSource = signal<LabelSource | null>(null);
  readonly labelTitle = signal('');

  readonly search = new FormControl('', { nonNullable: true });
  readonly status = new FormControl(true, { nonNullable: true });
  readonly form: ProductoForm = new FormGroup({
    sku: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(SKU_PATTERN)] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(250)] }),
    unidadBaseId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    manejaLote: new FormControl(false, { nonNullable: true }),
    manejaVencimiento: new FormControl(false, { nonNullable: true }),
    tratamientoIva: new FormControl<TratamientoIva>('GRAVADO', { nonNullable: true }),
    codigoBarras: new FormControl('', { nonNullable: true, validators: [barcodeValidator] }),
  });

  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  private readonly loadRequests = new Subject<void>();

  constructor() {
    this.search.setValue(this.route.snapshot.queryParamMap.get('texto') ?? '', { emitEvent: false });
    this.listen();
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    this.status.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.loadUnits();
  }

  unitLabel(id: number): string { return this.unitNames().get(id) ?? `#${id}`; }
  ivaLabel(value: TratamientoIva): string { return this.ivaOptions.find(o => o.value === value)?.label ?? value; }
  invalid(name: keyof ProductoForm['controls']): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }
  skuError(): string {
    return this.form.controls.sku.hasError('required') ? this.common.REQUIRED : this.common.INVALID_FORMAT;
  }

  barcodeError(): string {
    const c = this.form.controls.codigoBarras;
    const e = this.ui.BARCODE_ERRORS;
    if (c.hasError('barcodeCheckDigit')) return e.CHECK_DIGIT;
    if (c.hasError('barcodeMaxLength')) return e.MAX_LENGTH;
    return e.CHARS;
  }

  openLabel(p: ProductoResponse): void {
    this.labelTitle.set(`${this.ui.LABEL.TITLE} · ${p.sku}`);
    this.labelSource.set(this.productos.etiquetaFuente(p));
    this.labelVisible.set(true);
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
      switchMap(() => this.productos.listar({
      texto: this.search.value.trim(),
      activo: this.status.value,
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

  loadUnits(): void {
    this.unitsError.set(false);
    this.unidades.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.units.set(list.map(u => ({ ...u, label: `${u.codigo} · ${u.nombre}` }))),
      error: () => this.unitsError.set(true),
    });
  }

  openCreate(): void {
    this.resetForm();
    this.editing.set(null);
    this.form.controls.unidadBaseId.enable();
    this.idempotencyKey = crypto.randomUUID();
    this.lastSubmitted = '';
    if (this.unitsError() || this.units().length === 0) { this.loadUnits(); }
    this.dialogVisible.set(true);
  }

  openEdit(p: ProductoResponse): void {
    this.resetForm();
    this.editing.set(p);
    this.form.setValue({
      sku: p.sku, nombre: p.nombre, unidadBaseId: p.unidadBaseId,
      manejaLote: p.manejaLote, manejaVencimiento: p.manejaVencimiento, tratamientoIva: p.tratamientoIva,
      codigoBarras: p.codigoBarras ?? '',
    });
    this.form.controls.unidadBaseId.disable();
    this.dialogVisible.set(true);
  }

  closeDialog(): void { this.resetForm(); }

  save(): void {
    this.submitted.set(true);
    this.saveError.set(null);
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const raw = this.form.getRawValue();
    const request: ProductoRequest = {
      sku: raw.sku.trim(), nombre: raw.nombre.trim(), unidadBaseId: raw.unidadBaseId!,
      manejaLote: raw.manejaLote, manejaVencimiento: raw.manejaVencimiento, tratamientoIva: raw.tratamientoIva,
      codigoBarras: normalizeBarcode(raw.codigoBarras),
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
      ? this.productos.actualizar(current.id, current.version, request)
      : this.productos.crear(request, this.idempotencyKey);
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
        this.saving.set(false);
        this.saveError.set(this.describe(err, this.ui.SAVE_ERROR));
      },
    });
  }

  confirmToggle(p: ProductoResponse): void {
    this.confirm.confirm({
      message: p.activo ? this.ui.CONFIRM_DEACTIVATE : this.ui.CONFIRM_REACTIVATE,
      header: p.sku,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: p.activo ? this.common.DEACTIVATE : this.common.REACTIVATE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.toggle(p),
    });
  }

  private toggle(p: ProductoResponse): void {
    this.productos.cambiarEstado(p.id, !p.activo, p.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: p.activo ? this.ui.DEACTIVATED : this.ui.REACTIVATED });
        this.load();
      },
      error: (err: HttpErrorResponse & { userMessage?: string }) => {
        this.toast.add({ severity: 'error', summary: this.ui.STATE_ERROR, detail: this.describe(err, '') });
        if (err.status === 409) { this.load(); }
      },
    });
  }

  private describe(err: HttpErrorResponse & { userMessage?: string }, fallback: string): string {
    if (err.status === 409) { return this.barcodeConflict(err) ?? this.common.CONFLICT_HINT; }
    if (err.status === 403) { return this.common.FORBIDDEN_HINT; }
    return err.userMessage ?? fallback;
  }

  // The server names the product that already owns the code; show it as is.
  private barcodeConflict(err: HttpErrorResponse & { userMessage?: string }): string | null {
    const message = typeof err.error?.mensaje === 'string' ? err.error.mensaje : null;
    return message && /c[oó]digo de barras/i.test(message) ? message : null;
  }

  private resetForm(): void {
    this.form.reset({ sku: '', nombre: '', unidadBaseId: null, manejaLote: false, manejaVencimiento: false, tratamientoIva: 'GRAVADO', codigoBarras: '' });
    this.submitted.set(false);
    this.saveError.set(null);
  }
}
