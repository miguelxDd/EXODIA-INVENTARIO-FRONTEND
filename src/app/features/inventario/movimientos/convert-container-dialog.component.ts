import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, output, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { CONVERSION_UI } from '@core/constants';
import { ContenedorStockResponse } from '@core/models';
import { MovimientoService, UnidadService } from '@core/services';
import { codedErrorMessage, inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

@Component({
  selector: 'app-convert-container-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectModule,
    FormFieldComponent, ProductoLabelComponent,
  ],
  template: `
    <p-dialog [header]="ui.TITLE(row().codigoBarras)" [visible]="true" (visibleChange)="closed.emit()" [modal]="true"
      [draggable]="false" styleClass="dialog-sm">
      <p><app-producto-label [id]="row().productoId" /></p>
      <p class="field-hint">{{ ui.HELP }}</p>
      <p class="field-hint">{{ ui.AVAILABLE(row().stockCantidad, currentUnit()) }}</p>
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
        <div class="form-grid form-grid--1">
          <app-form-field [error]="fieldErrors.of('unidadDestinoId')" [label]="ui.UNIT" for="convert-unit" [control]="form.controls.unidadDestinoId">
            <p-select inputId="convert-unit" formControlName="unidadDestinoId" [options]="units()" optionLabel="label" optionValue="id"
              [filter]="true" filterBy="label" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('cantidadOrigen')" [label]="ui.QUANTITY" for="convert-qty" [control]="form.controls.cantidadOrigen">
            <p-inputNumber inputId="convert-qty" formControlName="cantidadOrigen" [min]="0" [max]="row().stockCantidad"
              [maxFractionDigits]="6" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('comentarios')" [label]="ui.COMMENTS" for="convert-notes">
            <input pInputText id="convert-notes" formControlName="comentarios" maxlength="500" />
          </app-form-field>
        </div>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.SUBMIT" icon="pi pi-check" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class ConvertContainerDialogComponent implements OnInit {
  private readonly movements = inject(MovimientoService);
  private readonly unitService = inject(UnidadService);
  private readonly destroyRef = inject(DestroyRef);

  readonly row = input.required<ContenedorStockResponse>();
  readonly converted = output<string>();
  readonly closed = output<void>();

  readonly ui = CONVERSION_UI;
  readonly units = signal<{ id: number; label: string; code: string }[]>([]);
  readonly currentUnit = signal('');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    unidadDestinoId: new FormControl<number | null>(null, Validators.required),
    cantidadOrigen: new FormControl<number | null>(null, [Validators.required, Validators.min(0.000001)]),
    comentarios: new FormControl('', { nonNullable: true }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    this.form.controls.cantidadOrigen.setValue(this.row().stockCantidad);
    this.unitService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: units => {
        this.currentUnit.set(units.find(u => u.id === this.row().unidadId)?.codigo ?? '');
        this.units.set(units.filter(u => u.id !== this.row().unidadId)
          .map(u => ({ id: u.id, code: u.codigo, label: `${u.codigo} · ${u.nombre}` })));
      },
      error: err => this.error.set(inventarioErrorMessage(err, CONVERSION_UI.UNITS_ERROR)),
    });
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { unidadDestinoId, cantidadOrigen, comentarios } = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.movements.convertir({
      contenedorId: this.row().contenedorId, unidadDestinoId: unidadDestinoId!, cantidadOrigen: cantidadOrigen!,
      comentarios: comentarios.trim() || undefined,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => this.converted.emit(CONVERSION_UI.DONE(result.codigoBarrasDestino, result.cantidadDestino,
        this.units().find(u => u.id === unidadDestinoId)?.code ?? '')),
      error: err => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        // The API names the units by their internal numbers when no rule links them.
        this.error.set(codedErrorMessage(err, CONVERSION_UI.ERROR, { 'INV-006': CONVERSION_UI.NO_RULE }));
      },
    });
  }
}
