import { ActivatedRoute, Router } from '@angular/router';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService, MenuItem, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI, REFERENCE_UI } from '@core/constants';
import {
  CategoriaInventario, CategoriaResponse, LabelSource, ProductoRequest, ProductoResponse, TratamientoIva, UnidadesMh, UnidadResponse,
} from '@core/models';
import { CatalogoMhService, CategoriaService, ProductoService, SessionService, UnidadService } from '@core/services';
import { ProductoRelacionesDialogComponent } from './producto-relaciones-dialog.component';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { barcodeValidator, normalizeBarcode } from './barcode-format';
import { canChangeBaseUnit } from './cambio-unidad/cambio-unidad.utils';
import { ProductoCambiosUnidadComponent } from './cambio-unidad/producto-cambios-unidad.component';
import { ProductoImagenComponent } from '@shared/components/producto-imagen/producto-imagen.component';
import { ProductoImagenEditorComponent } from './imagen/producto-imagen-editor.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { forbiddenText, serverMessage } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';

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
  categoriaInventario: FormControl<CategoriaInventario>;
  unidadMedidaMh: FormControl<number | null>;
  kit: FormControl<boolean>;
  categoriaId: FormControl<number | null>;
}>;

// A newer version is adopted only when nobody else changed the fields shown in the form.
function sameDetails(a: ProductoResponse, b: ProductoResponse): boolean {
  const keys = ['sku', 'nombre', 'unidadBaseId', 'manejaLote', 'manejaVencimiento', 'tratamientoIva',
    'codigoBarras', 'categoriaInventario', 'unidadMedidaMh', 'categoriaId', 'tipo', 'activo'] as const;
  return keys.every(key => a[key] === b[key]);
}

@Component({
  selector: 'app-productos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, TableModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DialogModule,
    InputTextModule, MessageModule, SelectModule, SelectButtonModule, TagModule, ToastModule, TooltipModule,
    ScanInputDirective, LabelPreviewDialogComponent, ProductoRelacionesDialogComponent, ProductoCambiosUnidadComponent,
    ProductoImagenComponent, ProductoImagenEditorComponent, MenuModule,
  ],
  template: `
    <p-toast />
    <app-label-preview-dialog [(visible)]="labelVisible" [title]="labelTitle()" [source]="labelSource()" />
    <p-confirmDialog />
    <p-menu #menu [model]="menuItems()" [popup]="true" appendTo="body" />
    <app-producto-relaciones-dialog [(producto)]="related" [units]="units()" [canWrite]="canEdit()" (changed)="load()" />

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
        @if (canSeeCategories) {
          <p-select [options]="categoryFilterOptions()" [formControl]="categoryFilter" optionLabel="ruta" optionValue="id"
            [filter]="true" filterBy="ruta" [showClear]="true" [placeholder]="ui.CATEGORY_FILTER" [ariaLabel]="ui.CATEGORY_FILTER"
            appendTo="body" />
        }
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
            <th class="image-col"><span class="sr-only">{{ imageUi.COLUMN }}</span></th>
            <th>{{ ui.COLUMNS.SKU }}</th>
            <th>{{ ui.COLUMNS.NAME }}</th>
            <th>{{ ui.COLUMNS.COMMERCIAL }}</th>
            <th>{{ ui.COLUMNS.CATEGORY }}</th>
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
            <td class="image-col"><app-producto-imagen [image]="p.imagen" [alt]="p.sku + ' · ' + p.nombre" /></td>
            <td><code>{{ p.sku }}</code></td>
            <td>{{ p.nombre }} @if (p.tipo === 'KIT') { <p-tag [value]="ui.KIT_TAG" severity="info" /> }</td>
            <td>{{ p.categoriaNombre || '—' }}</td>
            <td>{{ categoryLabel(p.categoriaInventario) }}</td>
            <td>@if (p.codigoBarras) { <code>{{ p.codigoBarras }}</code> } @else { — }</td>
            <td>{{ unitLabel(p.unidadBaseId) }}</td>
            <td>{{ p.manejaLote ? common.YES : common.NO }}</td>
            <td>{{ p.manejaVencimiento ? common.YES : common.NO }}</td>
            <td>{{ ivaLabel(p.tratamientoIva) }}</td>
            <td><p-tag [value]="p.activo ? common.ACTIVE : common.INACTIVE" [severity]="p.activo ? 'success' : 'secondary'" /></td>
            <td class="actions-col" pFrozenColumn alignFrozen="right" [frozen]="true">
              @if (canEdit()) {
                <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                  [pTooltip]="common.EDIT" [ariaLabel]="common.EDIT + ' ' + p.sku" (onClick)="openEdit(p)" />
              }
              <p-button icon="pi pi-ellipsis-v" [text]="true" [rounded]="true" severity="secondary"
                [pTooltip]="ui.MORE_ACTIONS" [ariaLabel]="ui.MORE_ACTIONS + ' ' + p.sku" (onClick)="openMenu($event, p, menu)" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="12" class="empty-msg">
            @if (!loadError()) {
              <strong>{{ ui.EMPTY }}</strong><br />{{ ui.EMPTY_HINT }}
            }
          </td></tr>
        </ng-template>
      </p-table>
    </section>

    <p-dialog [header]="editing() ? ui.EDIT_TITLE : ui.NEW_TITLE" [visible]="dialogVisible()" (visibleChange)="dialogVisible.set($event)" [modal]="true"
      [draggable]="false" styleClass="dialog-md" (onHide)="closeDialog()">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" id="producto-form" novalidate>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" /> }
        @if (unitsError()) { <p-message severity="warn" [text]="ui.UNITS_ERROR" /> }
        @if (editing(); as product) { <app-producto-cambios-unidad mode="notice" [producto]="product" /> }
        @if (dialogVisible()) {
          <app-producto-imagen-editor [productId]="editing()?.id ?? null" [image]="editing()?.imagen ?? null"
            [label]="editorLabel()" (changed)="refreshEditing()" />
        }
        <app-form-section [heading]="ui.SECTIONS.IDENTITY">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('sku')" [label]="ui.FIELDS.SKU" for="prod-sku" [control]="form.controls.sku" [hint]="ui.SKU_HINT" [messages]="{ pattern: common.INVALID_FORMAT }">
              <input id="prod-sku" pInputText formControlName="sku" maxlength="25" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('nombre')" [label]="ui.FIELDS.NAME" for="prod-nombre" [control]="form.controls.nombre">
              <input id="prod-nombre" pInputText formControlName="nombre" maxlength="250" autocomplete="off" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('unidadBaseId')" [label]="ui.FIELDS.UNIT" for="prod-unidad" [control]="form.controls.unidadBaseId" [hint]="editing() ? ui.UNIT_LOCKED : ui.UNIT_HINT">
              <p-select inputId="prod-unidad" [options]="units()" formControlName="unidadBaseId" optionLabel="label"
                optionValue="id" [filter]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.FIELDS.MH_UNIT" for="prod-unidad-mh" [hint]="ui.MH_UNIT_HINT"
              [error]="fieldErrors.of('unidadMedidaMh') ?? (mhError() ? ui.MH_UNIT_ERROR : null)">
              <p-select inputId="prod-unidad-mh" [options]="mhUnits()" formControlName="unidadMedidaMh" optionLabel="label"
                optionValue="codigo" [filter]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.FIELDS.BARCODE" for="prod-barcode" [control]="form.controls.codigoBarras" [hint]="ui.BARCODE_HINT" [error]="fieldErrors.of('codigoBarras') ?? (invalid('codigoBarras') ? barcodeError() : null)">
              <input id="prod-barcode" pInputText formControlName="codigoBarras" maxlength="48" inputmode="text"
                autocomplete="off" scanInput (scanned)="form.controls.codigoBarras.setValue($event)" />
            </app-form-field>
            @if (canSeeCategories) {
              <app-form-field [error]="fieldErrors.of('categoriaId')" [label]="ui.FIELDS.COMMERCIAL" for="prod-categoria-comercial"
                [hint]="categoriesError() ? ui.COMMERCIAL_ERROR : ui.COMMERCIAL_HINT">
                <p-select inputId="prod-categoria-comercial" [options]="categoryOptions()" formControlName="categoriaId" optionLabel="ruta"
                  optionValue="id" [filter]="true" [showClear]="true" appendTo="body" />
              </app-form-field>
            }
            @if (editing()?.gtin14; as gtin) {
              <div class="form-field">
                <span>{{ ui.GTIN }}</span>
                <code class="gtin">{{ gtin }}</code>
                <small class="field-hint">{{ ui.GTIN_HINT }}</small>
              </div>
            }
          </div>
        </app-form-section>
        <app-form-section [heading]="ui.SECTIONS.CONTROL">
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('tratamientoIva')" [label]="ui.FIELDS.IVA" for="prod-iva" [hint]="ui.IVA_HINT">
              <p-select inputId="prod-iva" [options]="ivaOptions" formControlName="tratamientoIva" optionLabel="label"
                optionValue="value" appendTo="body" />
            </app-form-field>
          </div>
          <div class="form-grid">
            <app-form-field [error]="fieldErrors.of('categoriaInventario')" [label]="ui.FIELDS.CATEGORY" for="prod-categoria" [hint]="ui.CATEGORY_HINT">
              <p-select inputId="prod-categoria" [options]="categories" formControlName="categoriaInventario" optionLabel="label"
                optionValue="value" appendTo="body" />
            </app-form-field>
          </div>
          <div class="form-grid">
            <div class="form-check">
              <p-checkbox inputId="prod-kit" formControlName="kit" [binary]="true" />
              <label for="prod-kit">{{ ui.FIELDS.KIT }} <span class="field-hint">{{ ui.KIT_HINT }}</span></label>
            </div>
            <div class="form-check">
              <p-checkbox inputId="prod-lote" formControlName="manejaLote" [binary]="true" />
              <label for="prod-lote">{{ ui.FIELDS.LOT }} <span class="field-hint">{{ ui.LOT_HINT }}</span></label>
            </div>
            <div class="form-check">
              <p-checkbox inputId="prod-venc" formControlName="manejaVencimiento" [binary]="true" />
              <label for="prod-venc">{{ ui.FIELDS.EXPIRY }} <span class="field-hint">{{ ui.EXPIRY_HINT }}</span></label>
            </div>
          </div>
        </app-form-section>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogVisible.set(false)" />
        <p-button [label]="editing() ? common.SAVE : common.CREATE" icon="pi pi-check" [loading]="saving()" [disabled]="imageBusy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .gtin { align-self: flex-start; }
    .search-input { width: min(22rem, 100%); }
    .actions-col { width: 6rem; text-align: right; white-space: nowrap; }
    .image-col { width: 3.5rem; }
    :host ::ng-deep .p-datatable-table :is(th, td) { padding-inline: 0.35rem; font-size: 0.875rem; }
    .empty-msg { text-align: center; padding: 2rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); color: var(--p-text-color); padding: 0.15em 0.4em; border-radius: 4px; }
    .note { margin-bottom: 1rem; }
  `,
})
export class ProductosPageComponent {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productos = inject(ProductoService);
  private readonly unidades = inject(UnidadService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly session = inject(SessionService);
  private readonly catalogoMh = inject(CatalogoMhService);
  private readonly categoriaApi = inject(CategoriaService);

  private readonly imageEditor = viewChild(ProductoImagenEditorComponent);

  readonly imageUi = CATALOGO_UI.IMAGE;
  readonly imageBusy = computed(() => this.imageEditor()?.busy() ?? false);
  readonly menuItems = signal<MenuItem[]>([]);
  readonly ui = CATALOGO_UI.PRODUCTS;
  readonly common = CATALOGO_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly ivaOptions = [...CATALOGO_UI.PRODUCTS.IVA];
  readonly categories = [...CATALOGO_UI.PRODUCTS.CATEGORIES];
  readonly statusOptions = [
    { label: CATALOGO_UI.COMMON.STATUS_ACTIVE, value: true },
    { label: CATALOGO_UI.COMMON.STATUS_INACTIVE, value: false },
  ];

  readonly canCreate = computed(() => this.session.can('catalogo.producto.crear'));
  readonly canEdit = computed(() => this.session.can('catalogo.producto.editar'));
  readonly canToggle = computed(() => this.session.can('catalogo.producto.cambiar_estado'));
  readonly canChangeUnit = computed(() => canChangeBaseUnit(this.session));
  readonly unitChange = CATALOGO_UI.UNIT_CHANGE;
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
  readonly editorLabel = computed(() => {
    const product = this.editing();
    return product ? `${product.sku} · ${product.nombre}` : this.ui.NEW_TITLE;
  });
  private readonly unitNames = computed(() => new Map(this.units().map(u => [u.id, u.label])));

  readonly dialogVisible = signal(false);
  readonly labelVisible = signal(false);
  readonly labelSource = signal<LabelSource | null>(null);
  readonly labelTitle = signal('');
  readonly related = signal<ProductoResponse | null>(null);
  private readonly mh = signal<UnidadesMh | null>(null);
  readonly canSeeCategories = this.session.can('catalogo.categoria.consultar');
  private readonly commercial = signal<CategoriaResponse[]>([]);
  readonly categoriesError = signal(false);
  // An inactive category stays visible on the products that already have it.
  readonly categoryFilterOptions = this.commercial.asReadonly();
  readonly categoryOptions = computed(() => this.commercial().filter(c => c.activo || c.id === this.editing()?.categoriaId));
  readonly mhError = signal(false);
  readonly mhUnits = computed(() => (this.mh()?.catalogo ?? []).map(u => ({ codigo: u.codigo, label: `${u.codigo} · ${u.nombre}` })));

  readonly search = new FormControl('', { nonNullable: true });
  readonly status = new FormControl(true, { nonNullable: true });
  readonly categoryFilter = new FormControl<number | null>(null);
  readonly form: ProductoForm = new FormGroup({
    sku: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(SKU_PATTERN)] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(250)] }),
    unidadBaseId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    manejaLote: new FormControl(false, { nonNullable: true }),
    manejaVencimiento: new FormControl(false, { nonNullable: true }),
    tratamientoIva: new FormControl<TratamientoIva>('GRAVADO', { nonNullable: true }),
    codigoBarras: new FormControl('', { nonNullable: true, validators: [barcodeValidator] }),
    categoriaInventario: new FormControl<CategoriaInventario>('01', { nonNullable: true }),
    unidadMedidaMh: new FormControl<number | null>(null),
    kit: new FormControl(false, { nonNullable: true }),
    categoriaId: new FormControl<number | null>(null),
  });

  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  private readonly loadRequests = new Subject<void>();

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.search.setValue(this.route.snapshot.queryParamMap.get('texto') ?? '', { emitEvent: false });
    this.listen();
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    this.status.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.categoryFilter.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.loadUnits();
    this.loadMhUnits();
    this.loadCategories();
    this.form.controls.unidadBaseId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(unit => this.fillMhUnit(unit));
    this.form.controls.kit.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(kit => this.lockTracking(kit));
  }

  private loadCategories(): void {
    if (!this.canSeeCategories) return;
    this.categoriesError.set(false);
    this.categoriaApi.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.commercial.set(list),
      error: () => this.categoriesError.set(true),
    });
  }

  private loadMhUnits(): void {
    this.mhError.set(false);
    this.catalogoMh.unidades().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => this.mh.set(data),
      error: () => this.mhError.set(true),
    });
  }

  // The code belongs to the unit, so picking a unit proposes the one the company already uses.
  private fillMhUnit(unit: number | null): void {
    const known = this.mh()?.equivalencias.find(e => e.unidadBaseId === unit);
    const control = this.form.controls.unidadMedidaMh;
    if (known) { control.setValue(known.codigo); } else if (!control.dirty) { control.setValue(null); }
  }

  private lockTracking(kit: boolean): void {
    for (const control of [this.form.controls.manejaLote, this.form.controls.manejaVencimiento]) {
      if (kit) { control.setValue(false); control.disable(); } else { control.enable(); }
    }
  }

  categoryLabel(value: CategoriaInventario | undefined): string {
    return this.categories.find(c => c.value === value)?.label ?? '—';
  }

  unitLabel(id: number): string { return this.unitNames().get(id) ?? REFERENCE_UI.UNIT_UNAVAILABLE; }
  ivaLabel(value: TratamientoIva): string { return this.ivaOptions.find(o => o.value === value)?.label ?? value; }
  invalid(name: keyof ProductoForm['controls']): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }
  barcodeError(): string {
    const c = this.form.controls.codigoBarras;
    const e = this.ui.BARCODE_ERRORS;
    if (c.hasError('barcodeCheckDigit')) return e.CHECK_DIGIT;
    if (c.hasError('barcodeMaxLength')) return e.MAX_LENGTH;
    return e.CHARS;
  }

  openMenu(event: Event, p: ProductoResponse, menu: { toggle(event: Event): void }): void {
    this.menuItems.set(this.actionsFor(p));
    menu.toggle(event);
  }

  actionsFor(p: ProductoResponse): MenuItem[] {
    const items: MenuItem[] = [
      { label: this.ui.RELATIONS.ACTION, icon: 'pi pi-box', command: () => this.related.set(p) },
      { label: this.ui.LABEL.ACTION, icon: 'pi pi-tag', command: () => this.openLabel(p) },
    ];
    if (this.canChangeUnit() && p.tipo !== 'KIT' && p.activo) {
      items.push({ label: this.unitChange.ACTION, icon: 'pi pi-arrow-right-arrow-left', command: () => this.openUnitChange(p) });
    }
    if (this.canToggle()) {
      items.push({
        label: p.activo ? this.common.DEACTIVATE : this.common.REACTIVATE,
        icon: p.activo ? 'pi pi-ban' : 'pi pi-replay',
        command: () => this.confirmToggle(p),
      });
    }
    return items;
  }

  openLabel(p: ProductoResponse): void {
    this.labelTitle.set(`${this.ui.LABEL.TITLE} · ${p.sku}`);
    this.labelSource.set(this.productos.etiquetaFuente(p));
    this.labelVisible.set(true);
  }

  openUnitChange(p: ProductoResponse): void {
    void this.router.navigate(['/catalogo', 'productos', p.id, 'cambiar-unidad']);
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
      categoriaId: this.categoryFilter.value,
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
    this.loadMhUnits();
    this.loadCategories();
    this.dialogVisible.set(true);
  }

  openEdit(p: ProductoResponse): void {
    this.resetForm();
    this.editing.set(p);
    this.form.setValue({
      sku: p.sku, nombre: p.nombre, unidadBaseId: p.unidadBaseId,
      manejaLote: p.manejaLote, manejaVencimiento: p.manejaVencimiento, tratamientoIva: p.tratamientoIva,
      codigoBarras: p.codigoBarras ?? '', categoriaInventario: p.categoriaInventario ?? '01',
      unidadMedidaMh: p.unidadMedidaMh ?? null, kit: p.tipo === 'KIT', categoriaId: p.categoriaId ?? null,
    });
    this.loadMhUnits();
    this.loadCategories();
    this.form.controls.unidadBaseId.disable();
    this.dialogVisible.set(true);
  }

  closeDialog(): void { this.resetForm(); }

  save(): void {
    this.submitted.set(true);
    this.saveError.set(null);
    if (this.imageBusy()) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); focusFirstError(this.injector); return; }
    const raw = this.form.getRawValue();
    const request: ProductoRequest = {
      sku: raw.sku.trim(), nombre: raw.nombre.trim(), unidadBaseId: raw.unidadBaseId!,
      manejaLote: raw.manejaLote, manejaVencimiento: raw.manejaVencimiento, tratamientoIva: raw.tratamientoIva,
      codigoBarras: normalizeBarcode(raw.codigoBarras),
      categoriaInventario: raw.categoriaInventario, tipo: raw.kit ? 'KIT' : 'SIMPLE',
      // Sent only when chosen here, so a stale form never reverts the code shared by the unit.
      unidadMedidaMh: this.form.controls.unidadMedidaMh.dirty ? raw.unidadMedidaMh : null,
      ...this.categoryChange(),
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
      next: saved => {
        this.loadMhUnits();
        this.toast.add({ severity: 'success', summary: current ? this.ui.UPDATED : this.ui.CREATED });
        this.idempotencyKey = crypto.randomUUID();
        this.lastSubmitted = '';
        this.finishSave(saved);
      },
      error: (err: HttpErrorResponse & { userMessage?: string }) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.saveError.set(this.describe(err, this.ui.SAVE_ERROR));
      },
    });
  }

  private categoryChange(): Pick<ProductoRequest, 'categoriaId'> {
    const control = this.form.controls.categoriaId;
    const current = this.editing()?.categoriaId ?? null;
    if (!control.dirty || control.value === current) return {};
    return { categoriaId: control.value ?? 0 };
  }

  // The product is already saved here; a failed image keeps the dialog open on that product.
  private finishSave(saved: ProductoResponse): void {
    const editor = this.imageEditor();
    if (!editor?.hasPending()) { this.closeSaved(); return; }
    this.editing.set(saved);
    this.form.controls.unidadBaseId.disable();
    editor.send(saved.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(sent => {
      if (sent) { this.closeSaved(); return; }
      this.saving.set(false);
      this.saveError.set(this.imageUi.SAVED_WITHOUT_IMAGE);
      this.load();
    });
  }

  private closeSaved(): void {
    this.saving.set(false);
    this.dialogVisible.set(false);
    this.load();
  }

  refreshEditing(): void {
    const current = this.editing();
    this.load();
    if (!current || this.saving()) { return; }
    this.productos.obtenerPorId(current.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: fresh => {
        if (this.editing()?.id === fresh.id && sameDetails(current, fresh)) { this.editing.set(fresh); }
      },
      error: () => {},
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
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.toast.add({ severity: 'error', summary: this.ui.STATE_ERROR, detail: this.describe(err, '') });
        if (err.status === 409) { this.load(); }
      },
    });
  }

  private describe(err: HttpErrorResponse & { userMessage?: string }, fallback: string): string {
    if (err.status === 409) { return this.ruleConflict(err) ?? this.common.CONFLICT_HINT; }
    if (err.status === 403) { return forbiddenText(err, this.common.FORBIDDEN_HINT); }
    return err.userMessage ?? fallback;
  }

  // Business conflicts name the product, code or kit involved; show them as they come.
  private ruleConflict(err: HttpErrorResponse & { userMessage?: string }): string | null {
    const message = serverMessage(err);
    return message && /c[oó]digo de barras|GTIN|CAT-014|kit|componente/i.test(message) ? message : null;
  }

  private resetForm(): void {
    this.form.reset({ sku: '', nombre: '', unidadBaseId: null, manejaLote: false, manejaVencimiento: false, tratamientoIva: 'GRAVADO', codigoBarras: '',
      categoriaInventario: '01', unidadMedidaMh: null, kit: false, categoriaId: null });
    this.submitted.set(false);
    this.saveError.set(null);
  }
}
