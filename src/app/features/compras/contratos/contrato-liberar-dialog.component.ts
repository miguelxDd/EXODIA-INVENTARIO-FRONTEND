import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { COMPRAS_UI, CONTRATO_UI } from '@core/constants';
import { BodegaResponse, ContratoSuministro, LiberacionContrato, LiberacionRequest, Sucursal, UnidadSeleccion } from '@core/models';
import { ContratoSuministroService, ScopeOptionsService } from '@core/services';
import { businessNow } from '@core/utils/business-date';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { optionBody } from '@core/utils/unidad-opcion';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';

type OtherForm = FormGroup<{
  productoId: FormControl<number | null>; unidadId: FormControl<number | null>; presentacionId: FormControl<number | null>;
  cantidad: FormControl<number | null>; precioUnitario: FormControl<number | null>;
}>;

const other = (): OtherForm => new FormGroup({
  productoId: new FormControl<number | null>(null, Validators.required),
  unidadId: new FormControl<number | null>(null),
  presentacionId: new FormControl<number | null>(null),
  cantidad: new FormControl<number | null>(null, Validators.required),
  precioUnitario: new FormControl<number | null>(null, Validators.required),
});

@Component({
  selector: 'app-contrato-liberar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, FechaInicialDirective, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, FormFieldComponent, ProductoLabelComponent, ProductoPickerComponent,
    UnidadPickerComponent],
  template: `
    <p-dialog [header]="ui.RELEASE.HEADING(contract().numero)" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-lg">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <div class="form-grid form-grid--2">
          <app-form-field [label]="ui.RELEASE.DATE" for="lb-fecha" [control]="form.controls.fechaEmision" [error]="errors.of('fechaEmision')"
            [messages]="{ required: ui.REQUIRED }">
            <p-datepicker appFechaInicial inputId="lb-fecha" formControlName="fechaEmision" dateFormat="dd/mm/yy" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.RELEASE.DELIVERY" for="lb-entrega" [error]="errors.of('fechaEntregaEsperada')">
            <p-datepicker inputId="lb-entrega" formControlName="fechaEntregaEsperada" dateFormat="dd/mm/yy" [showClear]="true" appendTo="body" />
          </app-form-field>
          @if (contract().sucursalId === null) {
            <app-form-field [label]="ui.BRANCH" for="lb-sucursal" [error]="errors.of('sucursalId')">
              <p-select inputId="lb-sucursal" formControlName="sucursalId" [options]="branches()" optionLabel="nombre" optionValue="id"
                [showClear]="true" appendTo="body" />
            </app-form-field>
          }
          <app-form-field [label]="ui.RELEASE.WAREHOUSE" for="lb-bodega" [error]="errors.of('bodegaDestinoId')">
            <p-select inputId="lb-bodega" formControlName="bodegaDestinoId" [options]="warehouses()" optionLabel="nombre" optionValue="id"
              [showClear]="true" [filter]="true" filterBy="codigo,nombre" appendTo="body">
              <ng-template #item let-w>{{ w.codigo }} · {{ w.nombre }}</ng-template>
              <ng-template #selectedItem let-w>{{ w.codigo }} · {{ w.nombre }}</ng-template>
            </p-select>
          </app-form-field>
        </div>
        <app-form-field [label]="ui.RELEASE.NOTES" for="lb-notas" [error]="errors.of('observaciones')">
          <input pInputText id="lb-notas" formControlName="observaciones" maxlength="500" />
        </app-form-field>

        @if (errors.of('lineas') ?? errors.of('otras'); as message) { <p-message severity="error" [text]="message" role="alert" /> }
        @if (contract().lineas.length) {
          <div formArrayName="cantidades">
            @for (line of contract().lineas; track line.id; let i = $index) {
              <div class="line">
                <span><app-producto-label [id]="line.productoId" />
                  <small class="muted">{{ line.unidadNombre }} · {{ line.precio | currency: 'USD' : 'symbol' : '1.2-6' }}
                    @if (line.cantidadMaxima !== null) { · {{ ui.RELEASE.LEFT(left(line.cantidadMaxima, line.ordenado)) }} }</small>
                </span>
                <app-form-field [label]="ui.RELEASE.QUANTITY" [for]="'lb-cant-' + line.id" [error]="errors.of('lineas.' + i + '.cantidad')">
                  <p-inputNumber [inputId]="'lb-cant-' + line.id" [formControlName]="i" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
              </div>
            }
          </div>
        } @else {
          <h3>{{ ui.RELEASE.OTHER_LINES }}</h3>
          @for (line of form.controls.otras.controls; track line; let i = $index) {
            <div class="other" [formGroup]="line">
              <app-form-field [label]="ui.PRODUCT" [for]="'lb-prod-' + i" [control]="line.controls.productoId" [messages]="{ required: ui.REQUIRED }"
                [error]="errors.of('otras.' + i + '.productoId')">
                <app-producto-picker formControlName="productoId" [inputId]="'lb-prod-' + i" />
              </app-form-field>
              <div class="form-field">
                <label [for]="'lb-uni-' + i">{{ ui.UNIT }}</label>
                <app-unidad-picker [inputId]="'lb-uni-' + i" [productoId]="line.controls.productoId.value" uso="compra"
                  (selectionChange)="onUnit(line, $event)" />
              </div>
              <app-form-field [label]="ui.RELEASE.QUANTITY" [for]="'lb-ocant-' + i" [control]="line.controls.cantidad"
                [messages]="{ required: ui.REQUIRED }" [error]="errors.of('otras.' + i + '.cantidad')">
                <p-inputNumber [inputId]="'lb-ocant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="6" />
              </app-form-field>
              <app-form-field [label]="ui.PRICE" [for]="'lb-oprecio-' + i" [control]="line.controls.precioUnitario"
                [messages]="{ required: ui.REQUIRED }" [error]="errors.of('otras.' + i + '.precioUnitario')">
                <p-inputNumber [inputId]="'lb-oprecio-' + i" formControlName="precioUnitario" mode="currency" currency="USD" locale="en-US"
                  [min]="0" [maxFractionDigits]="6" />
              </app-form-field>
              <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true" [ariaLabel]="ui.REMOVE_LINE(i + 1)"
                (onClick)="form.controls.otras.removeAt(i)" />
            </div>
          }
          <p-button type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="addOther()" />
        }
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.RELEASE.SEND" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .line { display: grid; gap: 0.75rem; grid-template-columns: 2fr 1fr; align-items: center; }
    .other { display: grid; gap: 0.75rem; grid-template-columns: minmax(12rem, 2fr) repeat(3, minmax(8rem, 1fr)) auto; align-items: start; }
    .muted { color: var(--p-text-muted-color); display: block; }
    @media (max-width: 56rem) { .line, .other { grid-template-columns: 1fr; } }
  `,
})
export class ContratoLiberarDialogComponent implements OnInit {
  private readonly api = inject(ContratoSuministroService);
  private readonly scope = inject(ScopeOptionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = CONTRATO_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly contract = input.required<ContratoSuministro>();
  readonly released = output<LiberacionContrato[]>();
  readonly branches = signal<Sucursal[]>([]);
  readonly warehouses = signal<BodegaResponse[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    fechaEmision: new FormControl<Date | null>(businessNow(), Validators.required),
    fechaEntregaEsperada: new FormControl<Date | null>(null),
    sucursalId: new FormControl<number | null>(null),
    bodegaDestinoId: new FormControl<number | null>(null),
    observaciones: new FormControl('', { nonNullable: true }),
    cantidades: new FormArray<FormControl<number | null>>([]),
    otras: new FormArray<OtherForm>([]),
  });
  readonly errors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    const contract = this.contract();
    if (contract.lineas.length) {
      for (let i = 0; i < contract.lineas.length; i++) this.form.controls.cantidades.push(new FormControl<number | null>(null));
    } else {
      this.addOther();
    }
    const failed = (err: UiError) => this.error.set(serverDetail(err) || this.ui.RELEASE.WAREHOUSE_ERROR);
    this.scope.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.branches.set(list.filter(b => b.activa)), error: failed,
    });
    this.scope.warehouses(contract.sucursalId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.warehouses.set(list), error: failed,
    });
  }

  left(max: number, ordered: number): string {
    return String(Math.max(0, Math.round((max - ordered) * 1e6) / 1e6));
  }

  addOther(): void {
    this.form.controls.otras.push(other());
  }

  onUnit(line: OtherForm, selection: UnidadSeleccion | null): void {
    line.controls.unidadId.setValue(selection?.unidadId ?? null);
    line.controls.presentacionId.setValue(selection?.presentacionId ?? null);
  }

  /** The request and, for a contract with lines, which row each sent line came from. */
  request(): { request: LiberacionRequest | null; rows: number[] } {
    const v = this.form.getRawValue();
    const contract = this.contract();
    const rows: number[] = [];
    const lineas = contract.lineas.flatMap((line, i) => {
      const cantidad = v.cantidades[i];
      if (!cantidad) return [];
      rows.push(i);
      return [{ lineaId: line.id, cantidad }];
    });
    const otras = contract.lineas.length ? [] : v.otras.map(l => ({
      productoId: l.productoId!, ...optionBody(l), cantidad: l.cantidad!, precioUnitario: l.precioUnitario!,
    }));
    if (!lineas.length && !otras.length) return { request: null, rows };
    return {
      request: {
        fechaEmision: toIsoDate(v.fechaEmision!),
        ...(v.sucursalId === null ? {} : { sucursalId: v.sucursalId }),
        ...(v.bodegaDestinoId === null ? {} : { bodegaDestinoId: v.bodegaDestinoId }),
        ...(v.fechaEntregaEsperada ? { fechaEntregaEsperada: toIsoDate(v.fechaEntregaEsperada) } : {}),
        ...(v.observaciones.trim() ? { observaciones: v.observaciones.trim() } : {}),
        ...(lineas.length ? { lineas } : { otras }),
      },
      rows,
    };
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const { request, rows } = this.request();
    if (!request) {
      this.error.set(this.ui.RELEASE.NOTHING);
      return;
    }
    this.saving.set(true);
    this.api.liberar(this.contract().id, request, this.submission.keyFor(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: releases => {
        this.saving.set(false);
        this.visible.set(false);
        this.released.emit(releases);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err, { lineas: rows })) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }
}
