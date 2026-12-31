import { ChangeDetectionStrategy, Component, Injector, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { FORM_UI, PEDIDOS_VENTA_UI } from '@core/constants';
import { EntregaLineaRequest, PedidoVenta } from '@core/models';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { LotChoice, VentaLotePickerComponent } from '../ventas/venta-lote-picker.component';

interface DraftLine {
  readonly lineaId: number;
  readonly productoId: number;
  readonly unit: string;
  readonly factor: number;
  readonly max: number;
  readonly cantidad: number;
  readonly numeroLote: string | null;
  readonly contenedorId: number | null;
}

@Component({
  selector: 'app-pedido-entrega-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DecimalPipe, ButtonModule, DialogModule, InputNumberModule, MessageModule, ProductoLabelComponent,
    VentaLotePickerComponent, FormFieldComponent],
  template: `
    <p-dialog [header]="ui.TITLE(order().numero)" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-lg">
      <p class="muted">{{ ui.HINT }}</p>
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @for (line of lines(); track line.lineaId; let i = $index) {
        <fieldset class="line">
          <legend><app-producto-label [id]="line.productoId" /></legend>
          <app-form-field [label]="ui.QUANTITY" [for]="'en-cant-' + i" [hint]="ui.PENDING((line.max | number: '1.0-4') ?? '', line.unit)"
            [error]="lineError(line.lineaId)">
            <p-inputNumber [inputId]="'en-cant-' + i" [min]="0" [max]="line.max" [maxFractionDigits]="4" locale="en-US"
              [ngModel]="line.cantidad" (ngModelChange)="quantity(i, $event)" />
          </app-form-field>
          @if (line.cantidad > 0) {
            <app-venta-lote-picker class="lot" [inputId]="'en-lote-' + i" [productoId]="line.productoId" [bodegaId]="order().bodegaId"
              [numeroLote]="line.numeroLote" [contenedorId]="line.contenedorId" [contenedorCodigo]="null"
              [cantidadBase]="line.cantidad * line.factor" [unidad]="''" (choose)="lot(i, $event)" />
          }
        </fieldset>
      }
      <ng-template #footer>
        <p-button type="button" [label]="dismiss" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.SUBMIT" icon="pi pi-truck" [loading]="sending()" [disabled]="sending()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .muted { color: var(--p-text-muted-color); }
    .line { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.75rem; margin: 0 0 0.75rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; min-width: 0; }
  `,
})
export class PedidoEntregaDialogComponent {
  readonly order = input.required<PedidoVenta>();
  readonly sending = input(false);
  readonly failure = input<string | null>(null);
  /** The rejected response, to show its errors under the line they name. */
  readonly rejected = input<unknown>(null);
  readonly deliver = output<EntregaLineaRequest[]>();
  readonly closed = output<void>();

  readonly ui = PEDIDOS_VENTA_UI.ENTRY;
  readonly dismiss = PEDIDOS_VENTA_UI.DIALOG_DISMISS;
  readonly lines = signal<readonly DraftLine[]>([]);
  private readonly injector = inject(Injector);
  private readonly invalid = signal(false);
  private readonly fields = new ServerFieldErrors();
  private sent: readonly number[] = [];
  private readonly named = signal(false);
  readonly error = computed(() => this.invalid() ? this.ui.NOTHING
    : this.named() ? FORM_UI.ERRORS.CHECK_FIELDS : this.failure());

  constructor() {
    effect(() => {
      const order = this.order();
      untracked(() => this.lines.set(draftOf(order)));
    });
    effect(() => {
      const rejected = this.rejected();
      untracked(() => {
        this.fields.clear();
        this.named.set(!!rejected && this.fields.show(rejected) && this.sent.some(id => this.lineError(id) !== null));
        if (this.named()) focusFirstError(this.injector);
      });
    });
  }

  lineError(lineId: number): string | null {
    return this.fields.of(`lineas.${this.sent.indexOf(lineId)}.cantidad`);
  }

  quantity(index: number, value: number | null): void {
    this.invalid.set(false);
    this.named.set(false);
    this.fields.clear();
    this.update(index, { cantidad: value ?? 0 });
  }

  lot(index: number, choice: LotChoice | null): void {
    this.update(index, { numeroLote: choice?.numeroLote ?? null, contenedorId: choice?.contenedorId ?? null });
  }

  submit(): void {
    const chosen = this.lines().filter(line => line.cantidad > 0).map(line => ({
      lineaId: line.lineaId,
      cantidad: line.cantidad,
      ...(line.numeroLote !== null ? { numeroLote: line.numeroLote } : {}),
      ...(line.contenedorId !== null ? { contenedorId: line.contenedorId } : {}),
    }));
    if (!chosen.length) { this.invalid.set(true); return; }
    this.sent = chosen.map(line => line.lineaId);
    this.deliver.emit(chosen);
  }

  private update(index: number, change: Partial<DraftLine>): void {
    this.lines.update(lines => lines.map((line, i) => i === index ? { ...line, ...change } : line));
  }
}

// What is reserved leaves by default; without a reservation figure, everything pending.
export function draftOf(order: PedidoVenta): DraftLine[] {
  const progress = new Map(order.avance.map(a => [a.lineaId, a]));
  return order.lineas.flatMap(line => {
    const step = progress.get(line.id);
    if (!step || step.pendiente <= 0) return [];
    const held = step.apartada ?? step.pendiente;
    return [{
      lineaId: line.id, productoId: line.productoId, unit: line.unidadNombre ?? '', factor: line.factor || 1,
      max: step.pendiente, cantidad: Math.min(held, step.pendiente), numeroLote: null, contenedorId: null,
    }];
  });
}
