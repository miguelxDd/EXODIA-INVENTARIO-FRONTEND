import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { TIPO_DOCUMENTO_LABELS, VENTAS_CORRECCION_UI, VENTAS_UI } from '@core/constants';
import { CalculoCorreccion, LineaCorreccionRequest, PersonaAnulacion, TipoDocumentoVenta, Venta } from '@core/models';
import { VentaService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { UiError, serverDetail } from './venta-utils';

interface Fila {
  lineaId: number;
  productoId: number;
  cantidad: number;
  precio: number;
  descuento: number;
  descuentoEditado: boolean;
}

const persona = (): PersonaAnulacion => ({ nombre: '', tipoDocumento: '13', numDocumento: '' });

/** Precio, descuento y tipo de documento de una venta entregada, con el total anterior y el nuevo a la vista. */
@Component({
  selector: 'app-venta-correccion-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, TextareaModule,
    FormsModule, CurrencyPipe, DecimalPipe, ProductoLabelComponent],
  template: `
    <p-dialog [header]="ui.TITLE(sale().numero)" [(visible)]="visible" [modal]="true" styleClass="dialog-lg">
      <div class="stack">
        <p class="muted">{{ ui.INTRO }}</p>
        @if (sale().estado === 'FACTURADA') { <p-message severity="warn" [text]="ui.ACCEPTED_WARNING" /> }
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }

        <div class="field">
          <label for="co-tipo">{{ ui.DOCUMENT_TYPE }}</label>
          <p-select inputId="co-tipo" [options]="types" optionLabel="label" optionValue="value" [ngModel]="type()"
            (ngModelChange)="changeType($event)" appendTo="body" />
        </div>

        @for (row of rows(); track row.lineaId; let i = $index) {
          <fieldset class="line">
            <legend><app-producto-label [id]="row.productoId" /></legend>
            <span class="muted">{{ ui.QUANTITY }}: {{ row.cantidad | number:'1.0-4' }}</span>
            <div class="field">
              <label [for]="'co-precio-' + i">{{ ui.PRICE[type()] }}</label>
              <p-inputNumber [inputId]="'co-precio-' + i" mode="currency" currency="USD" locale="en-US" [min]="0"
                [minFractionDigits]="2" [maxFractionDigits]="6" [ngModel]="row.precio" (ngModelChange)="price(i, $event)" />
            </div>
            <div class="field">
              <label [for]="'co-descuento-' + i">{{ ui.DISCOUNT }}</label>
              <p-inputNumber [inputId]="'co-descuento-' + i" mode="currency" currency="USD" locale="en-US" [min]="0"
                [ngModel]="row.descuento" (ngModelChange)="discount(i, $event)" />
            </div>
          </fieldset>
        }

        <div class="field">
          <label for="co-motivo">{{ ui.REASON }}</label>
          <textarea pTextarea id="co-motivo" rows="2" maxlength="500" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
        </div>

        @if (sale().estado === 'FACTURADA') {
          @for (who of people; track who.id) {
            <fieldset class="line">
              <legend>{{ who.title }}</legend>
              <div class="field">
                <label [for]="who.id + '-nombre'">{{ ui.NAME }}</label>
                <input pInputText [id]="who.id + '-nombre'" maxlength="200" [ngModel]="who.value().nombre"
                  (ngModelChange)="person(who.value, 'nombre', $event)" />
              </div>
              <div class="field">
                <label [for]="who.id + '-tipo'">{{ ui.ID_TYPE }}</label>
                <p-select [inputId]="who.id + '-tipo'" [options]="idTypes" optionLabel="label" optionValue="value"
                  [ngModel]="who.value().tipoDocumento" (ngModelChange)="person(who.value, 'tipoDocumento', $event)" appendTo="body" />
              </div>
              <div class="field">
                <label [for]="who.id + '-numero'">{{ ui.ID_NUMBER }}</label>
                <input pInputText [id]="who.id + '-numero'" maxlength="25" [ngModel]="who.value().numDocumento"
                  (ngModelChange)="person(who.value, 'numDocumento', $event)" />
              </div>
            </fieldset>
          }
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
        <p-button type="button" [label]="ui.CALCULATE" severity="secondary" icon="pi pi-calculator" [loading]="calculating()"
          (onClick)="calculate()" />
        <p-button type="button" [label]="ui.SUBMIT" icon="pi pi-send" [loading]="sending()" [disabled]="!ready()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
    .line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; border: 1px solid var(--p-content-border-color); }
    .totals { display: grid; grid-template-columns: auto auto; justify-content: end; gap: 0.25rem 1.5rem; margin: 0; }
    .totals dd { margin: 0; text-align: right; }
    .strong { font-weight: 600; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
  `,
})
export class VentaCorreccionDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);

  readonly sale = input.required<Venta>();
  readonly visible = model(false);
  readonly done = output<Venta>();
  /** El servidor pudo cambiar aunque la corrección fallara. */
  readonly stale = output<void>();

  readonly ui = VENTAS_CORRECCION_UI;
  readonly types = (Object.keys(TIPO_DOCUMENTO_LABELS) as TipoDocumentoVenta[])
    .map(value => ({ value, label: TIPO_DOCUMENTO_LABELS[value] }));
  readonly idTypes = [...VENTAS_CORRECCION_UI.ID_TYPES];

  readonly type = signal<TipoDocumentoVenta>('01');
  readonly rows = signal<Fila[]>([]);
  readonly reason = signal('');
  readonly authorizer = signal(persona());
  readonly requester = signal(persona());
  readonly result = signal<CalculoCorreccion | null>(null);
  readonly error = signal<string | null>(null);
  readonly calculating = signal(false);
  readonly sending = signal(false);

  readonly people = [
    { id: 'co-autoriza', title: VENTAS_CORRECCION_UI.AUTHORIZER, value: this.authorizer },
    { id: 'co-solicita', title: VENTAS_CORRECCION_UI.REQUESTER, value: this.requester },
  ];

  readonly ready = computed(() => {
    const complete = (p: PersonaAnulacion) => !!p.nombre.trim() && !!p.numDocumento.trim();
    const result = this.result();
    return !!result && !!this.reason().trim()
      && (!result.invalidaAnterior || complete(this.authorizer()) && complete(this.requester()));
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
    this.authorizer.set(persona());
    this.requester.set(persona());
    this.result.set(null);
    this.error.set(null);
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
  }

  person(target: ReturnType<typeof signal<PersonaAnulacion>>, field: keyof PersonaAnulacion, value: string): void {
    target.update(current => ({ ...current, [field]: value }));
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
    this.calculating.set(true);
    this.error.set(null);
    this.result.set(null);
    this.ventas.calcularCorreccion(this.sale().id, this.type(), lines).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.calculating.set(false);
        then?.(result);
        this.result.set(result);
      },
      error: (err: UiError) => {
        this.calculating.set(false);
        this.error.set(this.message(err, this.ui.CALCULATE_FAILED));
      },
    });
  }

  submit(): void {
    const result = this.result();
    if (!result || !this.ready()) return;
    this.sending.set(true);
    this.error.set(null);
    this.ventas.corregir(this.sale().id, {
      version: this.sale().version, tipoDocumento: this.type(), lineas: this.lines(), motivo: this.reason().trim(),
      totalConfirmado: result.totalNuevo,
      ...(result.invalidaAnterior ? { responsable: this.authorizer(), solicitante: this.requester() } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        this.sending.set(false);
        this.visible.set(false);
        this.done.emit(sale);
      },
      error: (err: UiError) => {
        this.sending.set(false);
        this.error.set(this.message(err, this.ui.FAILED));
        this.stale.emit();
      },
    });
  }

  private message(err: UiError, base: string): string {
    if (err.status === 403) return forbiddenText(err, VENTAS_UI.COMMON.FORBIDDEN_HINT);
    const detail = serverDetail(err);
    return detail ? `${base} (${detail})` : base;
  }
}
