import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { COMPRAS_UI, PROVEEDOR_UI } from '@core/constants';
import { PrecioLista, PrecioListaRequest, UnidadSeleccion } from '@core/models';
import { ProveedorComercialService } from '@core/services';
import { businessNow } from '@core/utils/business-date';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { optionBody } from '@core/utils/unidad-opcion';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';

@Component({
  selector: 'app-proveedor-precios',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [CurrencyPipe, DecimalPipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DatePickerModule,
    FechaInicialDirective, InputNumberModule, InputTextModule, MessageModule, TableModule, FormFieldComponent,
    ProductoLabelComponent, ProductoPickerComponent, UnidadPickerComponent],
  template: `
    <p-confirmDialog key="precios" />
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
    @if (prices().length) {
      <p-table [value]="prices()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.PRICES.PRODUCT }}</th><th>{{ ui.PRICES.UNIT }}</th><th class="num">{{ ui.PRICES.MIN }}</th>
            <th class="num">{{ ui.PRICES.PRICE }}</th><th>{{ ui.PRICES.FROM }}</th><th>{{ ui.PRICES.TO }}</th><th>{{ ui.PRICES.REFERENCE }}</th><th></th>
          </tr>
        </ng-template>
        <ng-template #body let-p>
          <tr>
            <td><app-producto-label [id]="p.productoId" /></td>
            <td>{{ p.unidadNombre }}</td>
            <td class="num">{{ p.cantidadMinima | number: '1.0-6' }}</td>
            <td class="num">{{ p.precio | currency: p.moneda : 'symbol' : '1.2-6' }}</td>
            <td>{{ p.vigenteDesde | isoDate }}</td>
            <td>{{ p.vigenteHasta | isoDate }}</td>
            <td>{{ p.referencia }}</td>
            <td>
              @if (!p.activo) { <span class="muted">{{ ui.PRICES.RETIRED }}</span> }
              @else if (canManage()) {
                <p-button [label]="ui.PRICES.RETIRE" severity="secondary" [text]="true" size="small"
                  [ariaLabel]="ui.PRICES.RETIRE_ARIA(p.referencia || p.unidadNombre)" (onClick)="retire(p)" />
              }
            </td>
          </tr>
        </ng-template>
      </p-table>
    } @else {
      <p class="muted">{{ ui.PRICES.EMPTY }}</p>
    }
    @if (canManage()) {
      <form [formGroup]="form" (ngSubmit)="add()" novalidate>
        <h2>{{ ui.PRICES.ADD }}</h2>
        <div class="form-grid form-grid--2">
          <app-form-field [label]="ui.PRICES.PRODUCT" for="pp-producto" [control]="form.controls.productoId" [error]="errors.of('productoId')"
            [messages]="{ required: ui.REQUIRED }">
            <app-producto-picker formControlName="productoId" inputId="pp-producto" />
          </app-form-field>
          @if (productId(); as product) {
            <div class="form-field">
              <label for="pp-unidad">{{ ui.PRICES.UNIT }}</label>
              <app-unidad-picker inputId="pp-unidad" [productoId]="product" uso="compra" (selectionChange)="unit = $event" />
              @if (errors.of('unidadId')) { <small class="field-error" role="alert">{{ errors.of('unidadId') }}</small> }
            </div>
          }
          <app-form-field [label]="ui.PRICES.MIN" for="pp-minima" [error]="errors.of('cantidadMinima')">
            <p-inputNumber inputId="pp-minima" formControlName="cantidadMinima" [min]="0" [maxFractionDigits]="6" />
          </app-form-field>
          <app-form-field [label]="ui.PRICES.PRICE" for="pp-precio" [control]="form.controls.precio" [error]="errors.of('precio')"
            [messages]="{ required: ui.REQUIRED }">
            <p-inputNumber inputId="pp-precio" formControlName="precio" mode="currency" currency="USD" locale="en-US" [min]="0"
              [maxFractionDigits]="6" />
          </app-form-field>
          <app-form-field [label]="ui.PRICES.FROM" for="pp-desde" [control]="form.controls.vigenteDesde" [error]="errors.of('vigenteDesde')"
            [messages]="{ required: ui.REQUIRED }">
            <p-datepicker appFechaInicial inputId="pp-desde" formControlName="vigenteDesde" dateFormat="dd/mm/yy" [showIcon]="true" />
          </app-form-field>
          <app-form-field [label]="ui.PRICES.TO" for="pp-hasta" [error]="errors.of('vigenteHasta')">
            <p-datepicker inputId="pp-hasta" formControlName="vigenteHasta" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" />
          </app-form-field>
          <app-form-field [label]="ui.PRICES.REFERENCE" for="pp-ref" [error]="errors.of('referencia')">
            <input pInputText id="pp-ref" formControlName="referencia" maxlength="60" />
          </app-form-field>
        </div>
        <p-button type="submit" [label]="ui.PRICES.ADD" icon="pi pi-plus" [loading]="saving()" />
      </form>
    }
  `,
  styles: `
    h2 { font-size: 1.15rem; }
    form p-button { display: block; margin-top: 0.75rem; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ProveedorPreciosComponent implements OnInit {
  private readonly api = inject(ProveedorComercialService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = PROVEEDOR_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly supplierId = input.required<number>();
  readonly canManage = input(false);
  readonly prices = signal<PrecioLista[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  unit: UnidadSeleccion | null = null;

  readonly form = new FormGroup({
    productoId: new FormControl<number | null>(null, Validators.required),
    cantidadMinima: new FormControl<number | null>(null),
    precio: new FormControl<number | null>(null, Validators.required),
    vigenteDesde: new FormControl<Date | null>(businessNow(), Validators.required),
    vigenteHasta: new FormControl<Date | null>(null),
    referencia: new FormControl('', { nonNullable: true }),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly productId = toSignal(this.form.controls.productoId.valueChanges, { initialValue: null });

  ngOnInit(): void {
    this.api.precios(this.supplierId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: prices => this.prices.set(prices),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  add(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.notice.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    const request: PrecioListaRequest = {
      productoId: v.productoId!,
      ...(this.unit ? optionBody(this.unit) : {}),
      ...(v.cantidadMinima === null ? {} : { cantidadMinima: v.cantidadMinima }),
      precio: v.precio!,
      vigenteDesde: toIsoDate(v.vigenteDesde!),
      ...(v.vigenteHasta ? { vigenteHasta: toIsoDate(v.vigenteHasta) } : {}),
      ...(v.referencia.trim() ? { referencia: v.referencia.trim() } : {}),
    };
    this.saving.set(true);
    this.api.agregarPrecio(this.supplierId(), request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: prices => {
        this.prices.set(prices);
        this.saving.set(false);
        this.notice.set(this.ui.PRICES.ADDED);
        this.form.patchValue({ productoId: null, cantidadMinima: null, precio: null, referencia: '' });
        this.form.markAsUntouched();
        this.unit = null;
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err)) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  retire(price: PrecioLista): void {
    this.confirm.confirm({
      key: 'precios', message: this.ui.PRICES.RETIRE_CONFIRM, header: this.ui.PRICES.RETIRE, icon: 'pi pi-question-circle',
      acceptLabel: this.ui.PRICES.RETIRE, rejectLabel: this.common.CANCEL,
      accept: () => this.api.retirarPrecio(this.supplierId(), price.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: prices => {
          this.prices.set(prices);
          this.notice.set(this.ui.PRICES.REMOVED);
        },
        error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.SAVE_ERROR),
      }),
    });
  }
}
