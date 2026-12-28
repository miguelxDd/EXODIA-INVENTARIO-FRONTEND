import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { INVENTARIO_UI } from '@core/constants';
import { RecibirTransferenciaRequest, TransferenciaResponse } from '@core/models';
import { locationOptionLabel } from '@core/utils/location-path';
import { roundQuantity } from '@core/utils/unidad-opcion';
import { TransferenciaService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

const UI = INVENTARIO_UI.TRANSFERENCIAS;

function receiveRow(fb: NonNullableFormBuilder, id: number, code: string, quantity: number) {
  return fb.group({
    include: fb.control(true),
    contenedorId: fb.control(id),
    code: fb.control(code),
    pending: fb.control(quantity),
    cantidadRecibida: new FormControl<number | null>(quantity, [Validators.required, Validators.min(0.0001), Validators.max(quantity)]),
  });
}

type RowGroup = ReturnType<typeof receiveRow>;

@Component({
  selector: 'app-transferencia-receive-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, FormSectionComponent, ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, MessageModule, SelectModule],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      styleClass="dialog-md">
      @if (transferencia()) {
        @if (warehouses.locationsFailed()) {
          <p-message severity="error" [text]="warehouseUi.LOCATIONS_ERROR" />
          <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="retryLocations()" />
        }
        @if (rows.length === 0) {
          <p-message severity="info" [text]="ui.RECEIVE_NOTHING" />
        } @else {
          <form [formGroup]="form" (ngSubmit)="submit()" id="receive-form" class="form" novalidate>
            @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
            <app-form-field [label]="ui.RECEIVE_LOCATION" for="rc-ubicacion" [control]="form.controls.ubicacionDestinoId">
              <p-select inputId="rc-ubicacion" formControlName="ubicacionDestinoId" [options]="locations()" optionLabel="label" optionValue="id"
                [placeholder]="ui.RECEIVE_LOCATION_PLACEHOLDER" [filter]="true" filterBy="label" [emptyMessage]="ui.RECEIVE_NO_LOCATIONS" appendTo="body" />
            </app-form-field>
            <app-form-section [heading]="ui.RECEIVE_CONTAINERS">
              <div formArrayName="contenedores" class="form-lines">
                @for (row of rows.controls; track row; let i = $index) {
                  <div class="form-line" [formGroupName]="i">
                    <div class="form-check">
                      <p-checkbox [inputId]="'rc-inc-' + i" formControlName="include" [binary]="true" [ariaLabel]="ui.RECEIVE_BY_ROW" />
                      <label [for]="'rc-inc-' + i"><code>{{ row.controls.code.value }}</code></label>
                    </div>
                    <app-form-field [label]="ui.RECEIVE_QUANTITY + ' (' + ui.RECEIVE_PENDING + ': ' + row.controls.pending.value + ')'" [for]="'rc-qty-' + i" [control]="row.controls.cantidadRecibida">
                      <p-inputNumber [inputId]="'rc-qty-' + i" formControlName="cantidadRecibida" [min]="0" [max]="row.controls.pending.value" [maxFractionDigits]="4" />
                    </app-form-field>
                  </div>
                }
              </div>
            </app-form-section>
          </form>
        }
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="ui.RECEIVE" icon="pi pi-check" [loading]="saving()" [disabled]="rows.length === 0" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }`],
})
export class TransferenciaReceiveDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly transferencias = inject(TransferenciaService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly visible = model(false);
  readonly transferencia = input<TransferenciaResponse | null>(null);
  readonly received = output<TransferenciaResponse>();

  readonly ui = UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly title = computed(() => `${UI.RECEIVE_TITLE} ${this.transferencia()?.numeroTransferencia ?? ''}`.trim());
  readonly locations = computed(() =>
    this.warehouses.locationsOf(this.transferencia()?.bodegaDestinoId)
      .map(u => ({ id: u.id, label: locationOptionLabel(this.warehouses.pathOfLocation(u), u.codigo) })));

  readonly form = this.fb.group({
    ubicacionDestinoId: new FormControl<number | null>(null, Validators.required),
    contenedores: this.fb.array<RowGroup>([]),
  });
  get rows(): FormArray<RowGroup> { return this.form.controls.contenedores; }

  constructor() {
    effect(() => {
      const transfer = this.transferencia();
      if (!this.visible() || !transfer) return;
      untracked(() => {
        this.form.reset();
        this.rows.clear();
        transfer.contenedores.filter(c => !c.recibido)
          .map(c => ({ ...c, pending: roundQuantity(c.cantidad - (c.cantidadRecibida ?? 0)) }))
          .filter(c => c.pending > 0)
          .forEach(c => this.rows.push(receiveRow(this.fb, c.contenedorId, c.codigoBarras, c.pending)));
        this.submitError.set(null);
        this.warehouses.ensureLocations([transfer.bodegaDestinoId], true);
      });
    });
  }

  retryLocations(): void {
    this.warehouses.ensureLocations([this.transferencia()?.bodegaDestinoId], true);
  }

  submit(): void {
    const transfer = this.transferencia();
    if (!transfer || this.saving()) return;
    this.form.markAllAsTouched();
    const selected = this.rows.controls.filter(r => r.controls.include.value);
    if (this.form.controls.ubicacionDestinoId.invalid || selected.some(r => r.controls.cantidadRecibida.invalid)) {
      focusFirstError(this.injector);
      return;
    }
    if (selected.length === 0) {
      this.submitError.set(UI.RECEIVE_NOTHING);
      return;
    }
    const body: RecibirTransferenciaRequest = {
      ubicacionDestinoId: this.form.controls.ubicacionDestinoId.value!,
      contenedores: selected.map(r => ({ contenedorId: r.controls.contenedorId.value, cantidadRecibida: r.controls.cantidadRecibida.value ?? undefined })),
    };
    this.saving.set(true);
    this.submitError.set(null);
    this.transferencias.recibir(transfer.id, body).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.saving.set(false);
        this.visible.set(false);
        this.received.emit(updated);
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(inventarioErrorMessage(err, UI.RECEIVE_ERROR));
      },
    });
  }
}
