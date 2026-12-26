import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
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
import { TransferenciaService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';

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
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, MessageModule, SelectModule],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      [style]="{ width: '48rem', maxWidth: '96vw' }">
      @if (transferencia()) {
        @if (warehouses.locationsFailed()) {
          <p-message severity="error" [text]="warehouseUi.LOCATIONS_ERROR" />
        }
        @if (rows.length === 0) {
          <p-message severity="info" [text]="ui.RECEIVE_NOTHING" />
        } @else {
          <form [formGroup]="form" (ngSubmit)="submit()" id="receive-form" class="dialog-form">
            <div class="form-field">
              <label for="rc-ubicacion">{{ ui.RECEIVE_LOCATION }}</label>
              <p-select inputId="rc-ubicacion" formControlName="ubicacionDestinoId" [options]="locations()" optionLabel="label" optionValue="id"
                [placeholder]="ui.RECEIVE_LOCATION_PLACEHOLDER" [invalid]="locationInvalid()" [emptyMessage]="ui.RECEIVE_NO_LOCATIONS" appendTo="body" />
              @if (locationInvalid()) { <small class="field-error">{{ common.REQUIRED }}</small> }
            </div>
            <h2 class="section-title">{{ ui.RECEIVE_CONTAINERS }}</h2>
            <div formArrayName="contenedores" class="lines">
              @for (row of rows.controls; track row; let i = $index) {
                <div class="line" [formGroupName]="i">
                  <div class="form-grid receive-row">
                    <div class="form-field row-check">
                      <p-checkbox [inputId]="'rc-inc-' + i" formControlName="include" [binary]="true" [ariaLabel]="ui.RECEIVE_BY_ROW" />
                      <label [for]="'rc-inc-' + i"><code>{{ row.controls.code.value }}</code></label>
                    </div>
                    <div class="form-field">
                      <label [for]="'rc-qty-' + i">{{ ui.RECEIVE_QUANTITY }} ({{ ui.RECEIVE_PENDING }}: {{ row.controls.pending.value }})</label>
                      <p-inputNumber [inputId]="'rc-qty-' + i" formControlName="cantidadRecibida" [min]="0" [max]="row.controls.pending.value" [maxFractionDigits]="4"
                        [invalid]="rowInvalid(row)" />
                    </div>
                  </div>
                </div>
              }
            </div>
            @if (submitError()) { <p-message severity="error" [text]="submitError()!" /> }
          </form>
        }
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="ui.RECEIVE" icon="pi pi-check" [loading]="saving()" [disabled]="rows.length === 0" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .section-title { margin: 0; font-size: 1.1rem; }
    .row-check { flex-direction: row; align-items: center; gap: 0.5rem; }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
  `],
  styleUrl: '../operacion-dialog.scss',
})
export class TransferenciaReceiveDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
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
    this.warehouses.locationsOf(this.transferencia()?.bodegaDestinoId).map(u => ({ id: u.id, label: `${u.codigo} · ${u.nombre}` })));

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
          .forEach(c => this.rows.push(receiveRow(this.fb, c.contenedorId, c.codigoBarras, c.cantidad)));
        this.submitError.set(null);
        this.warehouses.ensureLocations([transfer.bodegaDestinoId], true);
      });
    });
  }

  locationInvalid(): boolean {
    const c = this.form.controls.ubicacionDestinoId;
    return c.invalid && (c.touched || c.dirty);
  }

  rowInvalid(row: RowGroup): boolean {
    const c = row.controls.cantidadRecibida;
    return row.controls.include.value && c.invalid && (c.touched || c.dirty);
  }

  submit(): void {
    const transfer = this.transferencia();
    if (!transfer || this.saving()) return;
    this.form.markAllAsTouched();
    const selected = this.rows.controls.filter(r => r.controls.include.value);
    if (this.form.controls.ubicacionDestinoId.invalid || selected.some(r => r.controls.cantidadRecibida.invalid)) return;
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
