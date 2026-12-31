import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { CATALOGO_UI, REFERENCE_UI } from '@core/constants';
import { ProductoProveedorRequest, ProductoProveedorResponse, ProductoResponse, UnidadResponse } from '@core/models';
import { ProductoService, SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { ProductoPresentacionesComponent } from './producto-presentaciones.component';
import { ProductoInventarioComponent } from './producto-inventario.component';
import { EquivalenciasListaComponent } from '../equivalencias/equivalencias-lista.component';
import { ProductoCambiosUnidadComponent } from './cambio-unidad/producto-cambios-unidad.component';
import { serverMessage } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

type ApiError = HttpErrorResponse & { userMessage?: string };

const componentLine = (productoId: number | null = null, cantidad: number | null = 1) => new FormGroup({
  productoId: new FormControl<number | null>(productoId, Validators.required),
  cantidad: new FormControl<number | null>(cantidad, [Validators.required, Validators.min(0.000001)]),
});

@Component({
  selector: 'app-producto-relaciones-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, InputTextModule, MessageModule,
    SelectModule, TableModule, TabsModule, TagModule, FormFieldComponent, ProductoPickerComponent, TerceroPickerComponent,
    ProductoPresentacionesComponent, ProductoCambiosUnidadComponent, EquivalenciasListaComponent, ProductoInventarioComponent,
  ],
  template: `
    <p-dialog [header]="title()" [visible]="!!producto()" (visibleChange)="close()" [modal]="true" [draggable]="false"
      styleClass="dialog-xl">
      @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
      @if (producto(); as product) { <app-producto-cambios-unidad mode="notice" [producto]="product" /> }
      <p-tabs [value]="tab()" (valueChange)="tab.set($any($event))">
        <p-tablist>
          <p-tab value="presentations">{{ presentationsTab }}</p-tab>
          <p-tab value="equivalences">{{ equivalencesTab }}</p-tab>
          <p-tab value="suppliers">{{ ui.SUPPLIERS_TAB }}</p-tab>
          @if (isKit()) { <p-tab value="components">{{ ui.COMPONENTS_TAB }}</p-tab> }
          @if (hasInventory()) { <p-tab value="inventory">{{ inventoryTab }}</p-tab> }
          <p-tab value="unit-changes">{{ unitChangesTab }}</p-tab>
        </p-tablist>
        <p-tabpanels>
          <p-tabpanel value="presentations">
            @if (producto(); as product) {
              <app-producto-presentaciones [producto]="product" [units]="units()" [canWrite]="canWrite()" />
            }
          </p-tabpanel>

          <p-tabpanel value="equivalences">
            @if (tab() === 'equivalences' && producto()) {
              <app-equivalencias-lista [producto]="producto()" [canWrite]="canManageRules()" />
            }
          </p-tabpanel>

          @if (hasInventory()) {
            <p-tabpanel value="inventory">
              @if (tab() === 'inventory' && producto()) { <app-producto-inventario [productoId]="producto()!.id" /> }
            </p-tabpanel>
          }

          <p-tabpanel value="suppliers">
            <p-table [value]="suppliers()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
              <ng-template #header>
                <tr>
                  <th>{{ ui.SUPPLIER }}</th><th>{{ ui.SUPPLIER_CODE }}</th><th>{{ ui.PURCHASE_UNIT }}</th>
                  <th>{{ ui.COST }}</th><th>{{ ui.PRINCIPAL }}</th>
                  @if (canWrite()) { <th><span class="sr-only">{{ common.ACTIONS }}</span></th> }
                </tr>
              </ng-template>
              <ng-template #body let-s>
                <tr>
                  <td>{{ s.proveedorNombre }}<br /><small class="muted">{{ s.proveedorDocumento }}</small>
                    @if (!s.proveedorActivo) { <p-tag [value]="ui.INACTIVE_SUPPLIER" severity="secondary" /> }</td>
                  <td>{{ s.codigoProveedor || '—' }}</td>
                  <td>{{ unitLabel(s.unidadCompraId) }}</td>
                  <td>{{ s.costo ?? '—' }}</td>
                  <td>@if (s.principal) { <p-tag [value]="ui.PRINCIPAL" severity="success" /> }</td>
                  @if (canWrite()) {
                    <td class="row-actions">
                      <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                        [ariaLabel]="ui.EDIT_SUPPLIER" (onClick)="edit(s)" />
                      <p-button icon="pi pi-trash" [text]="true" [rounded]="true" severity="danger"
                        [ariaLabel]="ui.REMOVE" (onClick)="remove(s)" />
                    </td>
                  }
                </tr>
              </ng-template>
              <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.NO_SUPPLIERS }}</td></tr></ng-template>
            </p-table>

            @if (canWrite()) {
              <form class="form supplier-form" [formGroup]="supplierForm" (ngSubmit)="saveSupplier()" novalidate>
                <h3>{{ editing() ? ui.EDIT_SUPPLIER : ui.ADD_SUPPLIER }}</h3>
                <div class="form-grid">
                  <app-form-field [error]="fieldErrors.of('proveedorId')" [label]="ui.SUPPLIER" for="rel-proveedor" [control]="supplierForm.controls.proveedorId">
                    <app-tercero-picker inputId="rel-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
                  </app-form-field>
                  <app-form-field [error]="fieldErrors.of('codigoProveedor')" [label]="ui.SUPPLIER_CODE" for="rel-codigo">
                    <input id="rel-codigo" pInputText formControlName="codigoProveedor" maxlength="50" autocomplete="off" />
                  </app-form-field>
                  <app-form-field [error]="fieldErrors.of('unidadCompraId')" [label]="ui.PURCHASE_UNIT" for="rel-unidad">
                    <p-select inputId="rel-unidad" [options]="units()" formControlName="unidadCompraId" optionLabel="label"
                      optionValue="id" [filter]="true" appendTo="body" />
                  </app-form-field>
                  <app-form-field [error]="fieldErrors.of('costo')" [label]="ui.COST" for="rel-costo">
                    <p-inputnumber inputId="rel-costo" formControlName="costo" [min]="0" [maxFractionDigits]="6" locale="en-US" />
                  </app-form-field>
                </div>
                <div class="form-check">
                  <p-checkbox inputId="rel-principal" formControlName="principal" [binary]="true" />
                  <label for="rel-principal">{{ ui.PRINCIPAL_CHECK }}</label>
                </div>
                <div class="actions">
                  @if (editing()) { <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="resetSupplier()" /> }
                  <p-button type="submit" [label]="editing() ? common.SAVE : ui.ADD" icon="pi pi-check" [loading]="saving()" />
                </div>
              </form>
            }
          </p-tabpanel>

          <p-tabpanel value="unit-changes">
            @if (tab() === 'unit-changes' && producto()) {
              <app-producto-cambios-unidad [producto]="producto()!" [units]="units()" />
            }
          </p-tabpanel>

          @if (isKit()) {
            <p-tabpanel value="components">
              @if (lines().length === 0) { <p class="empty-msg">{{ ui.NO_COMPONENTS }}</p> }
              @for (line of lines(); track line; let i = $index) {
                <form class="component-line" [formGroup]="line">
                  <app-form-field [error]="fieldErrors.of('productoId')" [label]="ui.COMPONENT" [for]="'comp-' + i" [control]="line.controls.productoId">
                    <app-producto-picker [inputId]="'comp-' + i" formControlName="productoId" />
                  </app-form-field>
                  <app-form-field [error]="fieldErrors.of('cantidad')" [label]="ui.QUANTITY" [for]="'cant-' + i" [control]="line.controls.cantidad">
                    <p-inputnumber [inputId]="'cant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="6" locale="en-US" />
                  </app-form-field>
                  @if (canWrite()) {
                    <p-button icon="pi pi-trash" [text]="true" [rounded]="true" severity="danger" [ariaLabel]="ui.REMOVE"
                      (onClick)="removeLine(i)" />
                  }
                </form>
              }
              @if (canWrite()) {
                <div class="actions">
                  <p-button [label]="ui.ADD_COMPONENT" icon="pi pi-plus" severity="secondary" (onClick)="addLine()" />
                  <p-button [label]="ui.SAVE_COMPONENTS" icon="pi pi-check" [loading]="saving()" (onClick)="saveComponents()" />
                </div>
              }
            </p-tabpanel>
          }
        </p-tabpanels>
      </p-tabs>
      <ng-template #footer>
        <p-button [label]="ui.CLOSE" [text]="true" severity="secondary" (onClick)="close()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .supplier-form { margin-top: 1.5rem; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; margin-top: 0.75rem; }
    .component-line { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; margin-bottom: 0.5rem; }
    .component-line app-form-field { flex: 1 1 12rem; }
    .row-actions { white-space: nowrap; text-align: right; }
    .muted { color: var(--p-text-muted-color); }
    .empty-msg { text-align: center; padding: 1rem; color: var(--p-text-muted-color); }
  `,
})
export class ProductoRelacionesDialogComponent {
  private readonly productos = inject(ProductoService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);

  readonly producto = model<ProductoResponse | null>(null);
  readonly units = input<(UnidadResponse & { label: string })[]>([]);
  readonly canWrite = input(false);
  readonly changed = output<void>();

  readonly ui = CATALOGO_UI.PRODUCTS.RELATIONS;
  readonly presentationsTab = CATALOGO_UI.PRESENTATIONS.TAB;
  readonly unitChangesTab = CATALOGO_UI.UNIT_CHANGE.HISTORY_TAB;
  readonly common = CATALOGO_UI.COMMON;
  readonly equivalencesTab = CATALOGO_UI.EQUIVALENCES.TAB;
  readonly inventoryTab = CATALOGO_UI.PRODUCT_INVENTORY.TAB;
  readonly canManageRules = computed(() => this.session.can('catalogo.unidad.gestionar'));
  readonly hasInventory = computed(() => this.session.can('inventario.parametro.consultar'));
  readonly tab = signal<'presentations' | 'equivalences' | 'suppliers' | 'inventory' | 'components' | 'unit-changes'>('presentations');
  readonly suppliers = signal<ProductoProveedorResponse[]>([]);
  readonly lines = signal<ReturnType<typeof componentLine>[]>([]);
  readonly editing = signal<ProductoProveedorResponse | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private version = 0;

  readonly title = computed(() => `${this.producto()?.sku ?? ''} · ${this.producto()?.nombre ?? ''}`);
  readonly isKit = computed(() => this.producto()?.tipo === 'KIT');

  readonly supplierForm = new FormGroup({
    proveedorId: new FormControl<number | null>(null, Validators.required),
    codigoProveedor: new FormControl('', { nonNullable: true }),
    unidadCompraId: new FormControl<number | null>(null),
    costo: new FormControl<number | null>(null),
    principal: new FormControl(false, { nonNullable: true }),
  });

  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.supplierForm]);

  constructor() {
    effect(() => {
      const product = this.producto();
      if (product) { untracked(() => this.open(product)); }
    });
  }

  unitLabel(id: number): string { return this.units().find(u => u.id === id)?.label ?? REFERENCE_UI.UNIT_UNAVAILABLE; }

  close(): void { this.producto.set(null); }

  private open(product: ProductoResponse): void {
    this.tab.set('presentations');
    this.error.set(null);
    this.suppliers.set([]);
    this.lines.set([]);
    this.resetSupplier();
    this.loadSuppliers();
    if (product.tipo === 'KIT') { this.loadComponents(); }
  }

  private loadSuppliers(): void {
    this.loading.set(true);
    this.productos.proveedores(this.producto()!.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.suppliers.set(list); this.loading.set(false); },
      error: (err: ApiError) => { this.loading.set(false); this.fail(err, this.ui.LOAD_ERROR); },
    });
  }

  private loadComponents(): void {
    this.productos.componentes(this.producto()!.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.version = data.version;
        this.lines.set(data.componentes.map(c => componentLine(c.productoId, c.cantidad)));
      },
      error: (err: ApiError) => this.fail(err, this.ui.LOAD_ERROR),
    });
  }

  edit(relation: ProductoProveedorResponse): void {
    this.editing.set(relation);
    this.supplierForm.setValue({
      proveedorId: relation.proveedorId, codigoProveedor: relation.codigoProveedor ?? '',
      unidadCompraId: relation.unidadCompraId, costo: relation.costo, principal: relation.principal,
    });
    this.supplierForm.controls.proveedorId.disable();
  }

  resetSupplier(): void {
    this.editing.set(null);
    this.supplierForm.controls.proveedorId.enable();
    this.supplierForm.reset({ unidadCompraId: this.producto()?.unidadBaseId ?? null });
    this.idempotencyKey = crypto.randomUUID();
    this.lastSubmitted = '';
  }

  saveSupplier(): void {
    this.error.set(null);
    if (this.supplierForm.invalid) { this.supplierForm.markAllAsTouched(); return; }
    const raw = this.supplierForm.getRawValue();
    const current = this.editing();
    const request: ProductoProveedorRequest = {
      proveedorId: raw.proveedorId!, codigoProveedor: raw.codigoProveedor.trim() || null,
      unidadCompraId: raw.unidadCompraId, costo: raw.costo,
      // Left unset on a new link so the first supplier becomes the main one.
      principal: current || raw.principal ? raw.principal : undefined,
    };
    const serialized = JSON.stringify(request);
    if (!current && serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.saving.set(true);
    const call$ = current
      ? this.productos.actualizarProveedor(current, request)
      : this.productos.agregarProveedor(this.producto()!.id, request, this.idempotencyKey);
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.SUPPLIER_SAVED });
        this.resetSupplier();
        this.loadSuppliers();
      },
      error: (err: ApiError) => { if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector); this.saving.set(false); this.fail(err, this.ui.SAVE_ERROR); },
    });
  }

  remove(relation: ProductoProveedorResponse): void {
    this.error.set(null);
    this.productos.quitarProveedor(relation).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: this.ui.SUPPLIER_REMOVED });
        this.resetSupplier();
        this.loadSuppliers();
      },
      error: (err: ApiError) => this.fail(err, this.ui.SAVE_ERROR),
    });
  }

  addLine(): void { this.lines.update(list => [...list, componentLine()]); }

  removeLine(index: number): void { this.lines.update(list => list.filter((_, i) => i !== index)); }

  saveComponents(): void {
    this.error.set(null);
    const lines = this.lines();
    if (lines.some(line => line.invalid)) {
      lines.forEach(line => line.markAllAsTouched());
      this.error.set(this.ui.COMPONENT_REQUIRED);
      return;
    }
    this.saving.set(true);
    const body = lines.map(line => ({ productoId: line.value.productoId!, cantidad: line.value.cantidad! }));
    this.productos.guardarComponentes(this.producto()!.id, this.version, body)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: data => {
          this.saving.set(false);
          this.version = data.version;
          this.toast.add({ severity: 'success', summary: this.ui.COMPONENTS_SAVED });
          this.changed.emit();
        },
        error: (err: ApiError) => { if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector); this.saving.set(false); this.fail(err, this.ui.SAVE_ERROR); },
      });
  }

  private fail(err: ApiError, fallback: string): void {
    this.error.set(serverMessage(err) ?? err.userMessage ?? fallback);
  }
}
