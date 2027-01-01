import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, REPOSICION_UI } from '@core/constants';
import { ConversionReposicionRequest, SugerenciaReposicion } from '@core/models';
import { ReposicionService, ScopeOptionsService, SessionService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const MAX_LINES = 100;
const DECIMALS = 1e6;

@Component({
  selector: 'app-reposicion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, IsoDatePipe, FormsModule, ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule,
    MessageModule, ProgressSpinnerModule, SelectModule, TableModule, TagModule, FormFieldComponent, ProductoLabelComponent,
    ProductoPickerComponent, TerceroLabelComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <div class="links">
        @if (canSeeRules) { <a routerLink="/inventario/maximos-minimos">{{ ui.MIN_MAX }}</a> }
        <p-button [label]="ui.PARAMETERS" icon="pi pi-sliders-h" severity="secondary" routerLink="/compras/reposicion/parametros" />
      </div>
    </div>
    <form class="page-toolbar" [formGroup]="form">
      <app-form-field [label]="ui.WAREHOUSE" for="rp-bodega" [error]="errors.of('bodegaId')">
        <p-select inputId="rp-bodega" formControlName="bodegaId" [options]="warehouses()" optionLabel="label" optionValue="id"
          [filter]="true" filterBy="label" />
      </app-form-field>
      <app-form-field [label]="ui.PRODUCT" for="rp-producto" [error]="productError()">
        <app-producto-picker inputId="rp-producto" formControlName="productoId" />
      </app-form-field>
      @if (rows().length) {
        <app-form-field [label]="ui.SUPPLIER" for="rp-proveedor" [error]="errors.of('proveedorId')">
          <p-select inputId="rp-proveedor" [ngModel]="supplier()" (ngModelChange)="filterSupplier($event)" [ngModelOptions]="{ standalone: true }"
            [options]="suppliers()" optionLabel="label" optionValue="id" [showClear]="true" [placeholder]="ui.ALL_SUPPLIERS" />
        </app-form-field>
      }
    </form>
    <section class="surface-panel">
      @if (error()) {
        <div class="failed" role="alert">
          <p-message severity="error" [text]="error()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
          @if (historyTooLong()) { <a routerLink="/compras/reposicion/parametros">{{ ui.PARAMETERS }}</a> }
        </div>
      }
      @if (form.controls.bodegaId.value === null) {
        <p class="muted">{{ ui.CHOOSE_WAREHOUSE }}</p>
      } @else if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (visible().length) {
        <p class="muted">{{ ui.BASE_NOTE }}</p>
        <p-table [value]="visible()" dataKey="productoId" [selection]="selection()" (selectionChange)="select($event)"
          styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th class="check"><p-tableHeaderCheckbox [ariaLabel]="ui.SELECT_ALL" /></th>
              <th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.STOCK }}</th><th class="num">{{ ui.INCOMING }}</th>
              <th class="num">{{ ui.DAILY }}</th><th class="num">{{ ui.POINT }}</th><th class="num">{{ ui.TARGET }}</th>
              <th>{{ ui.TO_ORDER }}</th><th>{{ ui.SUPPLIER }}</th><th class="num">{{ ui.PRICE }}</th>
              <th class="num">{{ ui.LEAD }}</th><th>{{ ui.NEEDED }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td class="check"><p-tableCheckbox [value]="row" [ariaLabel]="ui.SELECT_ROW(row.producto)" /></td>
              <td class="product">
                <app-producto-label [id]="row.productoId" />
                <p-tag severity="secondary" [value]="ui.ORIGINS[row.origen]" />
                @if (rowError(asRow(row)); as message) { <small class="field-error" role="alert">{{ message }}</small> }
              </td>
              <td class="num">{{ row.existencia | number: '1.0-6' }}</td>
              <td class="num">{{ row.enCamino | number: '1.0-6' }}</td>
              <td class="num">{{ row.consumoDiario | number: '1.0-2' }}</td>
              <td class="num">{{ row.puntoPedido | number: '1.0-6' }}</td>
              <td class="num">{{ row.objetivo | number: '1.0-6' }}</td>
              <td>
                <div class="quantity">
                  <p-inputNumber [ngModel]="quantityOf(asRow(row))" (onInput)="setQuantity(asRow(row), $event.value)" [min]="0"
                    [maxFractionDigits]="6" inputStyleClass="quantity-input" [ariaLabel]="ui.QUANTITY_ARIA(row.producto)" />
                  <span>{{ row.unidad }}</span>
                </div>
                <small class="muted">{{ ui.SUGGESTED }}: {{ row.cantidad | number: '1.0-6' }}</small>
              </td>
              <td>
                @if (row.proveedorId) { <app-tercero-label [id]="row.proveedorId" /> }
                @else { <span class="muted">{{ ui.NO_SUPPLIER }}</span> }
              </td>
              <td class="num">{{ row.precio === null ? ui.NO_PRICE : (row.precio | currency: 'USD' : 'symbol' : '1.2-6') }}</td>
              <td class="num">{{ row.plazoDias }}</td>
              <td>{{ row.fechaRequerida | isoDate }}</td>
            </tr>
          </ng-template>
        </p-table>
        @if (canRequest || canOrder) {
          <div class="actions">
            <span role="status">{{ ui.SELECTED(selection().length) }}</span>
            @if (canRequest) {
              <p-button [label]="ui.REQUEST" icon="pi pi-shopping-cart" severity="secondary" [loading]="creating() === 'SOLICITUD'"
                [disabled]="!selection().length || creating() !== null" (onClick)="create('SOLICITUD')" />
            }
            @if (canOrder) {
              <p-button [label]="ui.ORDER" icon="pi pi-file" [loading]="creating() === 'ORDEN'"
                [disabled]="!selection().length || creating() !== null || orderBlock() !== null" (onClick)="create('ORDEN')" />
            }
          </div>
          @if (canOrder && orderBlock(); as reason) { <p class="muted">{{ reason }}</p> }
          @if (linesError(); as message) { <small class="field-error" role="alert">{{ message }}</small> }
          @if (actionError()) { <p-message severity="error" [text]="actionError()!" role="alert" /> }
        }
      } @else if (!error()) {
        <p class="muted">{{ supplier() === null ? ui.EMPTY : ui.EMPTY_SUPPLIER }}</p>
        @if (actionError()) { <p-message severity="error" [text]="actionError()!" role="alert" /> }
      }
    </section>
  `,
  styles: `
    .links, .failed, .actions, .quantity { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .quantity { flex-wrap: nowrap; }
    :host ::ng-deep .quantity-input { width: 7rem; }
    .actions { justify-content: flex-end; margin-top: 1rem; }
    .product { min-width: 14rem; }
    .product p-tag { display: inline-block; margin-top: 0.25rem; }
    .product .field-error { display: block; }
    .check { width: 3rem; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ReposicionPageComponent {
  private readonly api = inject(ReposicionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);
  private readonly submission = new IdempotentSubmission();

  readonly ui = REPOSICION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly canRequest = this.session.can('compras.solicitud.crear');
  readonly canOrder = this.session.can('compras.orden.crear');
  readonly canSeeRules = this.session.can('inventario.parametro.consultar');

  readonly form = new FormGroup({
    bodegaId: new FormControl<number | null>(null),
    productoId: new FormControl<number | null>(null),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly warehouses = signal<{ id: number; label: string }[]>([]);
  readonly rows = signal<SugerenciaReposicion[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly productError = signal<string | null>(null);
  readonly historyTooLong = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly creating = signal<'SOLICITUD' | 'ORDEN' | null>(null);
  readonly selection = signal<SugerenciaReposicion[]>([]);
  readonly supplier = signal<number | null>(null);
  private readonly quantities = signal<ReadonlyMap<number, number | null>>(new Map());
  private readonly rowErrors = signal<ReadonlyMap<number, string>>(new Map());
  private reading?: Subscription;

  readonly suppliers = computed(() => [...new Map(this.rows()
    .filter(r => r.proveedorId !== null).map(r => [r.proveedorId!, r.proveedor ?? ''])).entries()]
    .map(([id, label]) => ({ id, label })));
  readonly visible = computed(() => this.supplier() === null
    ? this.rows() : this.rows().filter(r => r.proveedorId === this.supplier()));

  readonly orderBlock = computed(() => {
    const chosen = this.selection();
    if (!chosen.length) return null;
    if (new Set(chosen.map(r => r.proveedorId)).size > 1) return this.ui.ORDER_ONE_SUPPLIER;
    return chosen.some(r => r.precio === null || r.proveedorId === null) ? this.ui.ORDER_NEEDS_PRICE : null;
  });
  readonly linesError = computed(() => this.errors.of('lineas'));

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.actionError.set(null);
      this.supplier.set(null);
      this.load();
    });
    inject(ScopeOptionsService).warehouses(null).pipe(takeUntilDestroyed()).subscribe({
      next: list => {
        this.warehouses.set(warehouseOptions(list));
        if (list.length === 1) this.form.controls.bodegaId.setValue(list[0].id);
      },
      error: () => this.error.set(this.ui.WAREHOUSES_ERROR),
    });
  }

  asRow(row: SugerenciaReposicion): SugerenciaReposicion { return row; }

  load(): void {
    const { bodegaId, productoId } = this.form.getRawValue();
    this.reading?.unsubscribe();
    this.error.set(null);
    this.productError.set(null);
    this.historyTooLong.set(false);
    this.errors.clear();
    this.rowErrors.set(new Map());
    this.selection.set([]);
    this.quantities.set(new Map());
    this.rows.set([]);
    if (bodegaId === null) return;
    this.loading.set(true);
    this.reading = this.api.sugerencias(bodegaId, productoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loading.set(false);
        const message = serverDetail(err) || this.ui.LOAD_ERROR;
        this.historyTooLong.set(readApiError(err).codigo === 'COM-REP-003');
        // Too many products to suggest at once: the way out is the product filter.
        if (readApiError(err).codigo === 'COM-REP-004') this.productError.set(message);
        else if (!this.errors.show(err)) this.error.set(message);
      },
    });
  }

  filterSupplier(id: number | null): void {
    this.supplier.set(id ?? null);
    this.selection.set([]);
  }

  select(rows: SugerenciaReposicion[]): void {
    this.selection.set(rows);
    this.errors.clear();
  }

  quantityOf(row: SugerenciaReposicion): number | null {
    const own = this.quantities();
    return own.has(row.productoId) ? own.get(row.productoId)! : row.cantidad;
  }

  setQuantity(row: SugerenciaReposicion, value: number | string | null | undefined): void {
    this.quantities.update(map => new Map(map).set(row.productoId, typeof value === 'number' ? value : null));
    this.rowErrors.update(map => {
      const next = new Map(map);
      next.delete(row.productoId);
      return next;
    });
  }

  rowError(row: SugerenciaReposicion): string | null {
    const own = this.rowErrors().get(row.productoId);
    if (own) return own;
    const chosen = this.selection().some(r => r.productoId === row.productoId);
    return chosen && this.canOrder && row.precio === null ? this.ui.ROW_NO_PRICE : null;
  }

  request(): ConversionReposicionRequest {
    return {
      bodegaId: this.form.controls.bodegaId.value!,
      // The chosen supplier settles an order whose rows have none in common.
      ...(this.supplier() === null ? {} : { proveedorId: this.supplier()! }),
      lineas: this.selection().map(row => {
        const quantity = this.quantityOf(row)!;
        // Only a quantity the user changed travels, in base units; otherwise the server's own stands.
        return quantity === row.cantidad ? { productoId: row.productoId }
          : { productoId: row.productoId, cantidadBase: Math.round(quantity * row.cantidadBase / row.cantidad * DECIMALS) / DECIMALS };
      }),
    };
  }

  create(kind: 'SOLICITUD' | 'ORDEN'): void {
    if (this.creating() !== null) return;
    this.actionError.set(null);
    this.errors.clear();
    const chosen = this.selection();
    const empty = chosen.filter(r => !this.quantityOf(r));
    this.rowErrors.set(new Map(empty.map(r => [r.productoId, this.ui.QUANTITY_REQUIRED])));
    if (!chosen.length || empty.length) return;
    if (chosen.length > MAX_LINES) {
      this.actionError.set(this.ui.TOO_MANY);
      return;
    }
    const request = this.request();
    const key = this.submission.keyFor({ kind, request });
    this.creating.set(kind);
    const command = kind === 'ORDEN' ? this.api.crearOrden(request, key) : this.api.crearSolicitud(request, key);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => void this.router.navigate(
        [created.tipo === 'ORDEN' ? '/compras/ordenes' : '/compras/solicitudes', created.documentoId]),
      error: (err: UiError) => this.failed(err),
    });
  }

  private failed(err: UiError): void {
    this.creating.set(null);
    const message = serverDetail(err) || this.ui.ACTION_ERROR;
    const code = readApiError(err).codigo;
    if (code === 'COM-REP-001') {
      this.load();
      this.actionError.set(message);
      return;
    }
    // The server names the product in the message, not in the field path.
    const row = code === 'COM-REP-007' || code === 'COM-REP-005' ? this.selection().find(r => message.startsWith(r.producto)) : undefined;
    if (row) this.rowErrors.set(new Map([[row.productoId, message]]));
    else if (!this.errors.show(err)) this.actionError.set(message);
  }
}
