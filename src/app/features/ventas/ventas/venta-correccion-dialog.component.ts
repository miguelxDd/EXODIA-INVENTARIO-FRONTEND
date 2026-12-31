import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { FORM_UI, TIPO_DOCUMENTO_LABELS, VENTAS_CORRECCION_UI } from '@core/constants';
import { CalculoCorreccion, LineaCorreccionRequest, PersonaAnulacion, TipoDocumentoVenta, Venta } from '@core/models';
import { VentaService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { command } from '@shared/utils/resource';
import { PERSON_FIELDS, PersonaAnulacionFieldsComponent, completePerson, emptyPerson } from './persona-anulacion-fields.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';

interface Fila {
  lineaId: number;
  productoId: number;
  cantidad: number;
  precio: number;
  descuento: number;
  descuentoEditado: boolean;
}


/** Precio, descuento y tipo de documento de una venta entregada, con el total anterior y el nuevo a la vista. */
@Component({
  selector: 'app-venta-correccion-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TextareaModule,
    FormsModule, CurrencyPipe, DecimalPipe, ProductoLabelComponent, FormFieldComponent, PersonaAnulacionFieldsComponent],
  template: `
    <p-dialog [header]="ui.TITLE(sale().numero)" [(visible)]="visible" [modal]="true" styleClass="dialog-lg">
      <div class="stack">
        <p class="muted">{{ ui.INTRO }}</p>
        @if (sale().estado === 'FACTURADA') { <p-message severity="warn" [text]="ui.ACCEPTED_WARNING" /> }
        @if (saving.error() ?? calculation.error(); as message) { <p-message severity="error" [text]="message" role="alert" /> }

        <app-form-field [label]="ui.DOCUMENT_TYPE" for="co-tipo" [error]="problem('tipoDocumento')">
          <p-select inputId="co-tipo" [options]="types" optionLabel="label" optionValue="value" [ngModel]="type()"
            (ngModelChange)="changeType($event)" [disabled]="calculation.busy()" appendTo="body" />
        </app-form-field>

        @for (row of rows(); track row.lineaId; let i = $index) {
          <fieldset class="line">
            <legend><app-producto-label [id]="row.productoId" /></legend>
            <span class="muted">{{ ui.QUANTITY }}: {{ row.cantidad | number:'1.0-4' }}</span>
            <app-form-field [label]="ui.PRICE[type()]" [for]="'co-precio-' + i" [error]="problem('lineas.' + i + '.precioUnitario')">
              <p-inputNumber [inputId]="'co-precio-' + i" mode="currency" currency="USD" locale="en-US" [min]="0"
                [minFractionDigits]="2" [maxFractionDigits]="6" [ngModel]="row.precio" (ngModelChange)="price(i, $event)" />
            </app-form-field>
            <app-form-field [label]="ui.DISCOUNT" [for]="'co-descuento-' + i" [error]="problem('lineas.' + i + '.descuento')">
              <p-inputNumber [inputId]="'co-descuento-' + i" mode="currency" currency="USD" locale="en-US" [min]="0"
                [ngModel]="row.descuento" (ngModelChange)="discount(i, $event)" />
            </app-form-field>
          </fieldset>
        }

        <app-form-field [label]="ui.REASON" for="co-motivo" [required]="true" [error]="reasonError()">
          <textarea pTextarea id="co-motivo" rows="2" maxlength="500" [ngModel]="reason()" (ngModelChange)="editReason($event)"></textarea>
        </app-form-field>

        @if (needsPeople()) {
          <app-persona-anulacion-fields prefix="co-autoriza" path="responsable" [heading]="ui.AUTHORIZER" [person]="authorizer()"
            (personChange)="edit(authorizer, $event)" [tried]="tried() && !!result()?.invalidaAnterior" [serverError]="saving.of" />
          <app-persona-anulacion-fields prefix="co-solicita" path="solicitante" [heading]="ui.REQUESTER" [person]="requester()"
            (personChange)="edit(requester, $event)" [tried]="tried() && !!result()?.invalidaAnterior" [serverError]="saving.of" />
        }

        @if (result(); as c) {
          <dl class="totals" aria-live="polite">
            <dt>{{ ui.CURRENT_TOTAL }}</dt><dd>{{ c.totalAnterior | currency:'USD' }}</dd>
            <dt>{{ ui.VAT }}</dt><dd>{{ c.ivaNuevo | currency:'USD' }}</dd>
            <dt>{{ ui.NEW_TOTAL }}</dt><dd class="strong">{{ c.totalNuevo | currency:'USD' }}</dd>
          </dl>
        }
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.CALCULATE" severity="secondary" icon="pi pi-calculator" [loading]="calculation.busy()"
          (onClick)="calculate()" />
        <p-button type="button" [label]="ui.SUBMIT" icon="pi pi-send" [loading]="saving.busy()" [disabled]="!result()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; border: 1px solid var(--p-content-border-color); }
    .totals { display: grid; grid-template-columns: auto auto; justify-content: end; gap: 0.25rem 1.5rem; margin: 0; }
    .totals dd { margin: 0; text-align: right; }
    .strong { font-weight: 600; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
  `,
})
export class VentaCorreccionDialogComponent {
  private readonly injector = inject(Injector);
  private readonly ventas = inject(VentaService);

  readonly sale = input.required<Venta>();
  readonly visible = model(false);
  readonly done = output<Venta>();
  /** El servidor pudo cambiar aunque la corrección fallara. */
  readonly stale = output<void>();

  readonly ui = VENTAS_CORRECCION_UI;
  readonly types = (Object.keys(TIPO_DOCUMENTO_LABELS) as TipoDocumentoVenta[])
    .map(value => ({ value, label: TIPO_DOCUMENTO_LABELS[value] }));

  readonly type = signal<TipoDocumentoVenta>('01');
  readonly rows = signal<Fila[]>([]);
  readonly reason = signal('');
  readonly authorizer = signal(emptyPerson());
  readonly requester = signal(emptyPerson());
  readonly result = signal<CalculoCorreccion | null>(null);
  readonly tried = signal(false);
  private readonly fields = ['tipoDocumento', 'lineas.*.precioUnitario', 'lineas.*.descuento'];
  readonly calculation = command(this.fields);
  readonly saving = command([...this.fields, 'motivo', ...PERSON_FIELDS]);

  readonly needsPeople = computed(() => this.sale().estado === 'FACTURADA');

  readonly ready = computed(() => {
    const result = this.result();
    return !!result && !!this.reason().trim()
      && (!result.invalidaAnterior || completePerson(this.authorizer()) && completePerson(this.requester()));
  });

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => this.reset());
    });
  }

  private reset(): void {
    const sale = this.sale();
    this.type.set(sale.tipoDocumento);
    this.rows.set(sale.lineas.map(line => ({
      lineaId: line.id, productoId: line.productoId, cantidad: line.cantidad, precio: line.precioUnitario,
      descuento: line.descuento ?? 0, descuentoEditado: false,
    })));
    this.reason.set('');
    this.authorizer.set(emptyPerson());
    this.requester.set(emptyPerson());
    this.result.set(null);
    this.tried.set(false);
    this.calculation.reset();
    this.saving.reset();
  }

  /** El servidor convierte los precios al régimen del otro documento. */
  changeType(type: TipoDocumentoVenta): void {
    this.type.set(type);
    this.rows.update(rows => rows.map(row => ({ ...row, descuentoEditado: false })));
    this.request(undefined, result => this.rows.update(rows => rows.map(row => {
      const line = result.lineas.find(l => l.lineaId === row.lineaId);
      return line ? { ...row, precio: line.precioUnitario, descuento: line.descuento } : row;
    })));
  }

  price(index: number, value: number | null): void {
    this.patch(index, { precio: value ?? 0 });
  }

  discount(index: number, value: number | null): void {
    this.patch(index, { descuento: value ?? 0, descuentoEditado: true });
  }

  private patch(index: number, change: Partial<Fila>): void {
    const current = this.rows()[index];
    if (Object.entries(change).every(([key, value]) => current[key as keyof Fila] === value)) return;
    this.rows.update(rows => rows.map((row, i) => i === index ? { ...row, ...change } : row));
    this.result.set(null);
    this.calculation.reset();
    this.saving.reset();
  }

  problem(path: string): string | null {
    return this.saving.of(path) ?? this.calculation.of(path);
  }

  reasonError(): string | null {
    return this.saving.of('motivo') ?? (this.tried() && !this.reason().trim() ? FORM_UI.ERRORS.REQUIRED : null);
  }

  editReason(value: string): void {
    this.reason.set(value);
    this.saving.reset();
  }

  edit(target: typeof this.authorizer, value: PersonaAnulacion): void {
    target.set(value);
    this.saving.reset();
  }

  calculate(): void {
    this.request(this.lines());
  }

  private lines(): LineaCorreccionRequest[] {
    return this.rows().map(row => ({
      lineaId: row.lineaId, precioUnitario: row.precio, ...(row.descuentoEditado ? { descuento: row.descuento } : {}),
    }));
  }

  private request(lines?: LineaCorreccionRequest[], then?: (result: CalculoCorreccion) => void): void {
    this.saving.reset();
    this.result.set(null);
    this.calculation.run(this.ventas.calcularCorreccion(this.sale().id, this.type(), lines), result => {
      then?.(result);
      this.result.set(result);
    });
  }

  submit(): void {
    const result = this.result();
    if (!result) return;
    if (!this.ready()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    this.saving.run(this.ventas.corregir(this.sale().id, {
      version: this.sale().version, tipoDocumento: this.type(), lineas: this.lines(), motivo: this.reason().trim(),
      totalConfirmado: result.totalNuevo,
      ...(result.invalidaAnterior ? { responsable: this.authorizer(), solicitante: this.requester() } : {}),
    }), sale => {
      this.visible.set(false);
      this.done.emit(sale);
    }, () => this.stale.emit());
  }
}
