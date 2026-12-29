// Uso: @if (open()) { <app-min-max-form-dialog [rule]="rule" (saved)="..." (closed)="..." /> }; sin [rule] crea una nueva.
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { MINMAX_UI } from '@core/constants';
import { MaximoMinimoResponse } from '@core/models';
import { MaximoMinimoService, PresentacionService, SessionService, WarehouseCacheService } from '@core/services';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

const positive: ValidatorFn = (control: AbstractControl) =>
  control.value == null || control.value > 0 ? null : { min: { min: 0.000001 } };

const ordered: ValidatorFn = group => {
  const { stockMinimo: min, stockMaximo: max } = group.value;
  return min != null && max != null && min > max ? { minOverMax: true } : null;
};

@Component({
  selector: 'app-min-max-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, BodegaLabelComponent,
    FormFieldComponent, ProductoLabelComponent, ProductoPickerComponent,
  ],
  template: `
    <p-dialog [header]="rule() ? ui.EDIT_TITLE : ui.CREATE_TITLE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true"
      [draggable]="false" styleClass="dialog-md">
      @if (!rule() && !catalogReadable) {
        <p-message severity="warn" [text]="ui.NEEDS_CATALOGO" />
      } @else {
        <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
          <div class="form-grid">
            @if (rule(); as current) {
              <div class="form-field span-full">
                <span class="field-label">{{ ui.PRODUCT }}</span><app-producto-label [id]="current.productoId" />
                <span class="field-label">{{ ui.BODEGA }}</span><app-bodega-label [id]="current.bodegaId" />
              </div>
            } @else {
              <app-form-field class="span-full" [label]="ui.PRODUCT" for="minmax-product" [error]="errors.of('productoId')" [control]="form.controls.productoId">
                <app-producto-picker inputId="minmax-product" formControlName="productoId" />
              </app-form-field>
              <app-form-field [label]="ui.BODEGA" for="minmax-warehouse" [error]="errors.of('bodegaId')" [control]="form.controls.bodegaId">
                <p-select inputId="minmax-warehouse" formControlName="bodegaId" [options]="warehouses.bodegaOptions()" optionLabel="label"
                  optionValue="id" [filter]="true" filterBy="label" appendTo="body" [placeholder]="ui.BODEGA_PLACEHOLDER" />
              </app-form-field>
              <app-form-field [label]="ui.UNIT" for="minmax-unit" [control]="form.controls.unidadId" [hint]="ui.UNIT_HINT"
                [error]="unitError() ? ui.UNIT_ERROR : errors.of('unidadId')">
                <p-select inputId="minmax-unit" formControlName="unidadId" [options]="units()" optionLabel="label" optionValue="id"
                  appendTo="body" [placeholder]="ui.UNIT_PLACEHOLDER" />
              </app-form-field>
            }
            <app-form-field [label]="ui.MIN" for="minmax-min" [error]="errors.of('stockMinimo')" [control]="form.controls.stockMinimo">
              <p-inputNumber inputId="minmax-min" formControlName="stockMinimo" [maxFractionDigits]="6" />
            </app-form-field>
            <app-form-field [label]="ui.MAX" for="minmax-max" [control]="form.controls.stockMaximo"
              [error]="form.hasError('minOverMax') ? ui.MIN_OVER_MAX : errors.of('stockMaximo')">
              <p-inputNumber inputId="minmax-max" formControlName="stockMaximo" [maxFractionDigits]="6" />
            </app-form-field>
            <app-form-field class="span-full" [label]="ui.REORDER" for="minmax-reorder" [error]="errors.of('puntoReorden')" [control]="form.controls.puntoReorden"
              [hint]="ui.REORDER_HINT">
              <p-inputNumber inputId="minmax-reorder" formControlName="puntoReorden" [maxFractionDigits]="6" />
            </app-form-field>
          </div>
          <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ ui.SAVE }}</button>
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" [text]="true" severity="secondary" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="!rule() && !catalogReadable"
          (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class MinMaxFormDialogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(MaximoMinimoService);
  private readonly presentations = inject(PresentacionService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly rule = input<MaximoMinimoResponse | null>(null);
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly ui = MINMAX_UI;
  readonly catalogReadable = inject(SessionService).can('catalogo.producto.consultar');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly unitError = signal(false);
  private readonly unitOptions = signal<{ id: number; label: string }[]>([]);
  readonly units = computed(() => this.unitOptions());
  private readonly productChanges = new Subject<number | null>();

  readonly form = new FormGroup({
    productoId: new FormControl<number | null>(null, Validators.required),
    bodegaId: new FormControl<number | null>(null, Validators.required),
    unidadId: new FormControl<number | null>(null, Validators.required),
    stockMinimo: new FormControl<number | null>(null, [Validators.required, positive]),
    stockMaximo: new FormControl<number | null>(null, [Validators.required, positive]),
    puntoReorden: new FormControl<number | null>(null, positive),
  }, { validators: ordered });
  readonly errors = serverFieldErrors([this.form]);

  constructor() {
    this.productChanges.pipe(
      switchMap(id => id == null ? of(null) : this.presentations.equivalencias(id).pipe(
        map(data => ({
          base: data.unidadBaseId,
          // A rule is kept in a unit; presentations are not units.
          options: data.opciones.filter(o => o.unidadId != null && o.presentacionId == null)
            .map(o => ({ id: o.unidadId!, label: o.nombre ?? '' })),
        })),
        catchError(() => {
          this.unitError.set(true);
          return of(null);
        }),
      )),
      takeUntilDestroyed(),
    ).subscribe(result => {
      this.unitOptions.set(result?.options ?? []);
      this.form.controls.unidadId.setValue(result?.options.some(o => o.id === result.base) ? result.base : null);
    });
    this.form.controls.productoId.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      this.unitError.set(false);
      this.productChanges.next(id);
    });
  }

  ngOnInit(): void {
    this.warehouses.loadBodegas();
    const rule = this.rule();
    if (!rule) return;
    this.form.patchValue({
      stockMinimo: rule.stockMinimo, stockMaximo: rule.stockMaximo, puntoReorden: rule.puntoReorden ?? null,
    }, { emitEvent: false });
    // Product, warehouse and unit cannot change, so they are not validated.
    for (const control of [this.form.controls.productoId, this.form.controls.bodegaId, this.form.controls.unidadId]) {
      control.disable({ emitEvent: false });
    }
  }

  submit(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const values = {
      stockMinimo: value.stockMinimo!, stockMaximo: value.stockMaximo!, puntoReorden: value.puntoReorden ?? undefined,
    };
    const rule = this.rule();
    const call = rule
      ? this.service.actualizar(rule.id,
        rule.puntoReorden != null && values.puntoReorden === undefined ? { ...values, limpiar: ['puntoReorden'] } : values)
      : this.service.crear({ ...values, productoId: value.productoId!, bodegaId: value.bodegaId!, unidadId: value.unidadId! });
    this.saving.set(true);
    this.error.set(null);
    this.errors.clear();
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.saved.emit(rule ? MINMAX_UI.UPDATED : MINMAX_UI.CREATED),
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(codedErrorMessage(err, MINMAX_UI.SAVE_ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }
}
