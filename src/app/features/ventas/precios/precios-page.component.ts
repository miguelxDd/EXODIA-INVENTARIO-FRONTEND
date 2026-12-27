import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { VENTAS_UI } from '@core/constants';
import { OpcionUnidad, PrecioVenta, UnidadSeleccion } from '@core/models';
import { EquivalenciaCacheService, ProductoCacheService, SessionService, VentaService } from '@core/services';
import { optionBody } from '@core/utils/unidad-opcion';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { PRICE_MESSAGES, UiError, fromIsoDate, serverDetail, toIsoDate } from '../ventas/venta-utils';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-precios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService, EquivalenciaCacheService],
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DatePickerModule, DialogModule,
    InputNumberModule, MessageModule, TableModule, SkeletonModule, ToastModule, TooltipModule, CurrencyPipe, IsoDatePipe,
    FormFieldComponent, ProductoLabelComponent, ProductoPickerComponent, UnidadPickerComponent,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button [label]="back" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="goBack()" />
        @if (session.isAdmin()) { <p-button [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" /> }
      </div>
    </div>
    @if (!session.isAdmin()) { <p class="muted">{{ ui.ADMIN_ONLY }}</p> }

    @if (loadError()) {
      <div class="stack" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    }

    <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
      [first]="first()" [totalRecords]="total()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
      <ng-template #header>
        <tr>
          <th>{{ ui.PRODUCT }}</th>
          <th>{{ ui.UNIT }}</th>
          <th class="num">{{ ui.PRICE }}</th>
          <th>{{ ui.VAT_COLUMN }}</th>
          <th>{{ ui.FROM }}</th>
          <th>{{ ui.TO }}</th>
          <th><span class="sr-only">{{ ui.ACTIONS }}</span></th>
        </tr>
      </ng-template>
      <ng-template #body let-row>
        <tr>
          <td><app-producto-label [id]="row.productoId" /></td>
          <td>
            @switch (units.state(row.productoId).status) {
              @case ('loading') { <p-skeleton width="6rem" /> }
              @default { {{ unitName(row) ?? ui.UNIT_UNKNOWN }} }
            }
          </td>
          <td class="num">{{ row.precio | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
          <td>{{ row.incluyeIva ? ui.WITH_VAT : ui.WITHOUT_VAT }}</td>
          <td>{{ row.vigenteDesde | isoDate }}</td>
          <td>{{ row.vigenteHasta ? (row.vigenteHasta | isoDate) : ui.OPEN_END }}</td>
          <td class="actions">
            @if (session.isAdmin()) {
              <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" [pTooltip]="ui.EDIT" [ariaLabel]="ui.EDIT" (onClick)="open(row)" />
              <p-button icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true" [pTooltip]="ui.DELETE" [ariaLabel]="ui.DELETE" (onClick)="remove(row)" />
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr><td colspan="7" class="empty-msg">{{ loadError() ? '' : ui.EMPTY }}</td></tr>
      </ng-template>
    </p-table>

    <p-dialog [header]="editing() ? ui.EDIT : ui.NEW" [visible]="visible()" (visibleChange)="visible.set($event)"
      [modal]="true" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }
        <div class="form-grid form-grid--1">
          @if (editing(); as price) {
            <div class="form-field"><span class="field-label">{{ ui.PRODUCT }}</span><app-producto-label [id]="price.productoId" /></div>
            <div class="form-field"><span class="field-label">{{ ui.UNIT }}</span><span>{{ unitName(price) ?? ui.UNIT_UNKNOWN }}</span></div>
          } @else {
            <app-form-field [label]="ui.PRODUCT" for="pr-producto" [control]="form.controls.productoId">
              <app-producto-picker formControlName="productoId" inputId="pr-producto" />
            </app-form-field>
            @if (form.controls.productoId.value !== null) {
              <div class="form-field">
                <label for="pr-unidad">{{ ui.UNIT }}</label>
                <app-unidad-picker inputId="pr-unidad" [productoId]="form.controls.productoId.value" uso="venta"
                  (selectionChange)="unit.set($event)" />
              </div>
            }
          }
          <app-form-field [label]="ui.PRICE" for="pr-precio" [control]="form.controls.precio" [messages]="priceMessages">
            <p-inputNumber inputId="pr-precio" formControlName="precio" mode="currency" currency="USD" locale="en-US"
              [min]="0" [minFractionDigits]="2" [maxFractionDigits]="6" />
          </app-form-field>
          <div class="form-check">
            <p-checkbox inputId="pr-iva" formControlName="incluyeIva" [binary]="true" />
            <label for="pr-iva">{{ ui.INCLUDES_VAT }}</label>
          </div>
          <app-form-field [label]="ui.FROM" for="pr-desde" [control]="form.controls.vigenteDesde">
            <p-datepicker inputId="pr-desde" formControlName="vigenteDesde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.TO" for="pr-hasta" [control]="form.controls.vigenteHasta">
            <p-datepicker inputId="pr-hasta" formControlName="vigenteHasta" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
        </div>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; }
    .num { text-align: right; white-space: nowrap; }
    .actions { white-space: nowrap; }
  `,
})
export class PreciosPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly products = inject(ProductoCacheService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  readonly session = inject(SessionService);

  readonly ui = VENTAS_UI.PRICES;
  readonly priceMessages = PRICE_MESSAGES;
  readonly back = VENTAS_UI.COMMON.BACK;
  readonly retry = VENTAS_UI.COMMON.RETRY;
  readonly pageSize = PAGE_SIZE;

  readonly rows = signal<PrecioVenta[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly visible = signal(false);
  readonly editing = signal<PrecioVenta | null>(null);
  readonly units = inject(EquivalenciaCacheService);
  readonly unit = signal<UnidadSeleccion | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly form = new FormGroup({
    productoId: new FormControl<number | null>(null, Validators.required),
    precio: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    incluyeIva: new FormControl(true, { nonNullable: true }),
    vigenteDesde: new FormControl<Date | null>(null, Validators.required),
    vigenteHasta: new FormControl<Date | null>(null),
  });

  private idempotencyKey = '';
  private lastSubmitted = '';

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ventas.precios(this.first() / PAGE_SIZE, PAGE_SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.products.ensure(page.contenido.map(p => p.productoId));
        this.units.ensure(page.contenido.map(p => p.productoId));
        this.rows.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  unitName(price: PrecioVenta): string | null {
    const option: OpcionUnidad = price;
    return this.units.optionName(price.productoId, option);
  }

  open(price: PrecioVenta | null = null): void {
    this.editing.set(price);
    this.unit.set(null);
    this.saveError.set(null);
    this.form.reset({
      productoId: price?.productoId ?? null,
      precio: price?.precio ?? null,
      incluyeIva: price?.incluyeIva ?? true,
      vigenteDesde: price ? fromIsoDate(price.vigenteDesde) : new Date(),
      vigenteHasta: price?.vigenteHasta ? fromIsoDate(price.vigenteHasta) : null,
    });
    this.visible.set(true);
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const unit = this.unit();
    if (!this.editing() && !unit) { this.saveError.set(this.ui.UNIT_NOT_READY); return; }
    const value = this.form.getRawValue();
    const option = unit ? optionBody(unit) : {};
    const change = {
      precio: value.precio!,
      incluyeIva: value.incluyeIva,
      vigenteDesde: toIsoDate(value.vigenteDesde!),
      vigenteHasta: value.vigenteHasta ? toIsoDate(value.vigenteHasta) : null,
    };
    const current = this.editing();
    const body = JSON.stringify([value.productoId, option, change]);
    if (body !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = body;
    }
    const request = current
      ? this.ventas.actualizarPrecio(current.id, current.version, change)
      : this.ventas.crearPrecio({ productoId: value.productoId!, ...option, ...change }, this.idempotencyKey);
    this.saving.set(true);
    this.saveError.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible.set(false);
        this.lastSubmitted = '';
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
        this.load();
      },
      error: (err: UiError) => {
        this.saving.set(false);
        this.saveError.set(serverDetail(err) || (err.userMessage ?? this.ui.SAVE_ERROR));
      },
    });
  }

  remove(price: PrecioVenta): void {
    this.confirm.confirm({
      header: this.ui.DELETE,
      message: this.ui.DELETE_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.DELETE,
      rejectLabel: this.ui.CANCEL,
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.ventas.eliminarPrecio(price.id, price.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.toast.add({ severity: 'success', summary: this.ui.DELETED }); this.load(); },
        error: (err: UiError) => this.toast.add({ severity: 'error', summary: serverDetail(err) || this.ui.DELETE_ERROR }),
      }),
    });
  }

  goBack(): void { void this.router.navigate(['/ventas/ventas']); }
}
