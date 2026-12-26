import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { INVENTARIO_UI } from '@core/constants';
import { CrearAjusteRequest } from '@core/models';
import { AjusteService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';

const UI = INVENTARIO_UI.AJUSTES;
const FORM = INVENTARIO_UI.FORM;

function ajusteLine(fb: NonNullableFormBuilder) {
  return fb.group({
    contenedorId: new FormControl<number | null>(null, Validators.required),
    cantidadNueva: new FormControl<number | null>(null),
    precioNuevo: new FormControl<number | null>(null),
  });
}

type LineGroup = ReturnType<typeof ajusteLine>;

@Component({
  selector: 'app-ajuste-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TextareaModule, ContenedorPickerComponent],
  template: `
    <p-dialog [header]="ui.NEW_TITLE" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      [style]="{ width: '60rem', maxWidth: '96vw' }">
      @if (warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="form_.LOAD_OPTIONS_ERROR" />
        <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="warehouses.loadBodegas(true)" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="ajuste-form" class="dialog-form">
          <div class="form-grid">
            <div class="form-field">
              <label for="aj-bodega">{{ form_.BODEGA }}</label>
              <p-select inputId="aj-bodega" formControlName="bodegaId" [options]="warehouses.bodegas()" optionLabel="nombre" optionValue="id"
                [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading()" [invalid]="invalid('bodegaId')" appendTo="body"
                [emptyMessage]="form_.NO_BODEGAS" />
              @if (invalid('bodegaId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
            </div>
            <div class="form-field">
              <label for="aj-tipo">{{ ui.TYPE }}</label>
              <p-select inputId="aj-tipo" formControlName="tipoAjusteCodigo" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
            </div>
          </div>
          <div class="form-field">
            <label for="aj-motivo">{{ ui.REASON }}</label>
            <textarea pTextarea id="aj-motivo" formControlName="motivo" rows="2" maxlength="2000"></textarea>
          </div>

          <div class="lines-header">
            <h2>{{ ui.LINES }}</h2>
            <p-button type="button" [label]="form_.ADD_LINE" icon="pi pi-plus" severity="secondary" size="small" (onClick)="addLine()" />
          </div>
          <div formArrayName="lineas" class="lines">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <div class="form-grid">
                  <div class="form-field">
                    <label [for]="'aj-cont-' + i">{{ form_.CONTAINER }}</label>
                    <app-contenedor-picker [inputId]="'aj-cont-' + i" formControlName="contenedorId" [bodegaId]="bodegaId()"
                      [invalid]="lineInvalid(i, 'contenedorId')" />
                  </div>
                  @if (usesQuantity()) {
                    <div class="form-field">
                      <label [for]="'aj-qty-' + i">{{ ui.NEW_QUANTITY }}</label>
                      <p-inputNumber [inputId]="'aj-qty-' + i" formControlName="cantidadNueva" [min]="0" [maxFractionDigits]="4" [invalid]="lineInvalid(i, 'cantidadNueva')" />
                    </div>
                  }
                  @if (usesPrice()) {
                    <div class="form-field">
                      <label [for]="'aj-price-' + i">{{ ui.NEW_PRICE }}</label>
                      <p-inputNumber [inputId]="'aj-price-' + i" formControlName="precioNuevo" [min]="0" [maxFractionDigits]="4" [invalid]="lineInvalid(i, 'precioNuevo')" />
                    </div>
                  }
                  <div class="form-field line-remove">
                    <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true" [ariaLabel]="form_.REMOVE_LINE"
                      [disabled]="lines.length === 1" (onClick)="removeLine(i)" />
                  </div>
                </div>
              </div>
            }
          </div>
          @if (submitError()) { <p-message severity="error" [text]="submitError()!" /> }
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="warehouses.bodegasFailed()" />
      </ng-template>
    </p-dialog>
  `,
  styleUrl: '../operacion-dialog.scss',
})
export class AjusteFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ajustes = inject(AjusteService);
  private readonly submission = new IdempotentSubmission();
  readonly warehouses = inject(WarehouseCacheService);

  readonly visible = model(false);
  readonly created = output<void>();

  readonly ui = UI;
  readonly form_ = FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly types = [...UI.TYPES];
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly bodegaId = signal<number | null>(null);
  readonly usesQuantity = signal(true);
  readonly usesPrice = signal(false);

  readonly form = this.fb.group({
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoAjusteCodigo: this.fb.control('CANTIDAD', Validators.required),
    motivo: this.fb.control('', Validators.maxLength(2000)),
    lineas: this.fb.array<LineGroup>([]),
  });
  get lines(): FormArray<LineGroup> { return this.form.controls.lineas; }

  constructor() {
    effect(() => { if (this.visible()) untracked(() => this.open()); });
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.bodegaId.set(id);
      this.lines.controls.forEach(l => l.controls.contenedorId.setValue(null));
    });
    this.form.controls.tipoAjusteCodigo.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.applyType());
  }

  addLine(): void {
    this.lines.push(ajusteLine(this.fb));
    this.applyType();
  }

  removeLine(index: number): void {
    if (this.lines.length > 1) this.lines.removeAt(index);
  }

  invalid(name: 'bodegaId'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  lineInvalid(index: number, name: 'contenedorId' | 'cantidadNueva' | 'precioNuevo'): boolean {
    const c = this.lines.at(index).controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.submitError.set(null);
    const body = this.buildRequest();
    this.ajustes.crear(body, this.submission.keyFor(body)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible.set(false);
        this.created.emit();
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
      },
    });
  }

  private applyType(): void {
    const type = this.form.controls.tipoAjusteCodigo.value;
    const quantity = type === 'CANTIDAD' || type === 'CANTIDAD_PRECIO';
    const price = type === 'PRECIO' || type === 'CANTIDAD_PRECIO';
    this.usesQuantity.set(quantity);
    this.usesPrice.set(price);
    this.lines.controls.forEach(l => {
      this.toggle(l.controls.cantidadNueva, quantity);
      this.toggle(l.controls.precioNuevo, price);
    });
  }

  private toggle(control: FormControl<number | null>, required: boolean): void {
    control.setValidators(required ? [Validators.required, Validators.min(0)] : []);
    if (!required) control.setValue(null);
    control.updateValueAndValidity({ emitEvent: false });
  }

  private buildRequest(): CrearAjusteRequest {
    const v = this.form.getRawValue();
    return {
      bodegaId: v.bodegaId!,
      tipoAjusteCodigo: v.tipoAjusteCodigo,
      motivo: v.motivo.trim() || undefined,
      lineas: v.lineas.map(l => ({
        contenedorId: l.contenedorId!,
        cantidadNueva: l.cantidadNueva ?? undefined,
        precioNuevo: l.precioNuevo ?? undefined,
      })),
    };
  }

  private open(): void {
    this.submission.reset();
    this.form.reset({ tipoAjusteCodigo: 'CANTIDAD' });
    this.lines.clear();
    this.addLine();
    this.bodegaId.set(null);
    this.submitError.set(null);
    this.warehouses.loadBodegas();
  }
}
