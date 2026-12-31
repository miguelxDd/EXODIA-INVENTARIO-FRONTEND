import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import {
  PEDIDOS_VENTA_UI, COTIZACIONES_VENTA_UI, COTIZACION_VENTA_ESTADO_LABELS, COTIZACION_VENTA_ESTADO_SEVERITY, TIPO_DOCUMENTO_LABELS, VENTAS_UI,
} from '@core/constants';
import { CotizacionVenta, LineaCotizacionVenta } from '@core/models';
import { AccionCotizacionVenta, CotizacionVentaService, ProductoCacheService, SessionService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { establishmentName } from '../ventas/registers';
import { UiError, serverDetail } from '../ventas/venta-utils';
import { FORM_UI } from '@core/constants/form.constants';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

type Dialog = 'aceptar' | 'rechazar' | 'anular' | null;

@Component({
  selector: 'app-cotizacion-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, ProgressSpinnerModule, TableModule,
    TagModule, TextareaModule, ToastModule, CurrencyPipe, DecimalPipe, IsoDatePipe, BodegaLabelComponent, ProductoLabelComponent,
    TerceroLabelComponent, FormFieldComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>
          @if (quote(); as q) {
            {{ q.numero }}@if (q.revision > 1) { <span class="muted"> r{{ q.revision }}</span> }
            <p-tag [value]="labels[q.estado]" [severity]="severities[q.estado]" />
          }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
    </div>

    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (loadError()) {
      <div role="alert" class="stack">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    } @else if (quote(); as q) {
      <div class="stack">
        @if (actionError()) { <p-message severity="error" [text]="actionError()!" role="alert" /> }

        <div class="actions" role="group" [attr.aria-label]="common.ACTIONS">
          @if (manages()) {
            @if (q.estado === 'BORRADOR') {
              <p-button [label]="ui.SEND" icon="pi pi-send" [loading]="acting() === 'enviar'" [disabled]="acting() !== null" (onClick)="run('enviar')" />
            }
            @if (q.estado === 'ENVIADA') {
              <p-button [label]="ui.ACCEPT" icon="pi pi-check" [disabled]="acting() !== null" (onClick)="openAccept()" />
              <p-button [label]="ui.REJECT" icon="pi pi-ban" severity="secondary" [outlined]="true" [disabled]="acting() !== null" (onClick)="openReason('rechazar')" />
            }
            @if (q.estado === 'ACEPTADA' && canSell() && !q.pedidoId) {
              <p-button [label]="ui.CONVERT" icon="pi pi-shopping-cart" [loading]="acting() === 'convertir'" [disabled]="acting() !== null" (onClick)="run('convertir')" />
            }
            @if (canOrder()) {
              <p-button [label]="orderUi.CREATE_FROM_QUOTE" icon="pi pi-shopping-bag" severity="secondary" [loading]="acting() === 'pedido'"
                [disabled]="acting() !== null" (onClick)="run('pedido')" />
            }
            @if (q.estado === 'BORRADOR' || q.estado === 'ENVIADA') {
              <p-button [label]="ui.EDIT" icon="pi pi-pencil" severity="secondary" (onClick)="edit()" />
            }
            <p-button [label]="ui.COPY" icon="pi pi-copy" severity="secondary" [outlined]="true" [loading]="acting() === 'copiar'"
              [disabled]="acting() !== null" (onClick)="run('copiar')" />
            @if (canVoid()) {
              <p-button [label]="ui.VOID" icon="pi pi-times" severity="danger" [outlined]="true" [disabled]="acting() !== null" (onClick)="openReason('anular')" />
            }
          }
          <p-button [label]="ui.PRINT" icon="pi pi-file-pdf" severity="secondary" [outlined]="true" [loading]="printing()" (onClick)="print()" />
          @if (q.ventaId) {
            <p-button [label]="ui.OPEN_SALE(q.ventaNumero!)" icon="pi pi-external-link" [text]="true" (onClick)="openSale(q.ventaId)" />
          }
          @if (q.pedidoId) {
            <p-button [label]="orderUi.OPEN_ORDER(q.pedidoNumero!)" icon="pi pi-external-link" [text]="true" (onClick)="openOrder(q.pedidoId)" />
          }
        </div>

        <dl class="summary surface-panel">
          <div><dt>{{ ui.COLUMNS.CUSTOMER }}</dt><dd><app-tercero-label [id]="q.clienteId" /></dd></div>
          <div><dt>{{ ui.COLUMNS.DATE }}</dt><dd>{{ q.fecha | isoDate }}</dd></div>
          <div><dt>{{ ui.VALID_UNTIL }}</dt><dd>{{ q.vigenteHasta | isoDate }}</dd></div>
          <div><dt>{{ ui.TERMS }}</dt><dd>{{ ui.TERMS_LABELS[q.condicion] }}</dd></div>
          <div><dt>{{ documentTitle }}</dt><dd>{{ documents[q.tipoDocumento] }}</dd></div>
          <div><dt>{{ ui.WAREHOUSE }}</dt><dd><app-bodega-label [id]="q.bodegaId" /></dd></div>
          <div><dt>{{ ui.REGISTER }}</dt><dd>{{ registerName() }}</dd></div>
          <div><dt>{{ ui.SELLER }}</dt><dd>{{ q.vendedorNombre ?? common.NO_VALUE }}</dd></div>
          @if (q.motivo) { <div class="wide"><dt>{{ ui.REASON }}</dt><dd>{{ q.motivo }}</dd></div> }
          <div class="wide"><dt>{{ ui.NOTES }}</dt><dd>{{ q.observaciones || common.NO_VALUE }}</dd></div>
        </dl>

        <section class="surface-panel" [attr.aria-label]="ui.PRODUCT">
        <p-table [value]="q.lineas" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.QUANTITY }}</th><th>{{ ui.UNIT }}</th>
              @if (accepted()) { <th class="num">{{ ui.ACCEPTED }}</th> }
              <th class="num">{{ ui.PRICE }}</th><th class="num">{{ ui.DISCOUNT }}</th><th class="num">{{ ui.AMOUNT }}</th>
              <th class="num">{{ ui.AVAILABLE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-line>
            <tr>
              <td>
                <app-producto-label [id]="line.productoId" />
                @if (line.listaPrecioNombre) { <small class="block muted">{{ lineUi.PRICE_LIST(line.listaPrecioNombre) }}</small> }
                @for (promo of line.promociones; track promo) { <p-tag severity="success" [value]="promo" /> }
              </td>
              <td class="num">{{ line.cantidad | number: '1.0-4' }}</td>
              <td>{{ line.unidadNombre ?? common.NO_VALUE }}</td>
              @if (accepted()) { <td class="num">{{ line.cantidadAceptada | number: '1.0-4' }}</td> }
              <td class="num">{{ line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
              <td class="num">{{ line.descuento + line.descuentoPromocion | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ line.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num" [class.short]="short($any(line))">
                {{ $any(line).disponible === null ? ui.UNKNOWN : ($any(line).disponible / $any(line).factor | number: '1.0-4') }}
                @if (short($any(line))) { <small class="block">{{ ui.SHORT }}</small> }
              </td>
            </tr>
          </ng-template>
        </p-table>

        <dl class="totals">
          @if (q.tipoDocumento === '03') {
            <div><dt>{{ ui.SUBTOTAL }}</dt><dd>{{ q.subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ ui.VAT }}</dt><dd>{{ q.iva | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          }
          <div class="grand"><dt>{{ ui.TOTAL }}</dt><dd>{{ q.total | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
        </dl>
        </section>

        @if (q.revisiones.length) {
          <section class="surface-panel">
            <h2>{{ ui.HISTORY }}</h2>
            <ul>
              @for (rev of q.revisiones; track rev.revision) {
                <li>{{ ui.REVISION(rev.revision) }} · {{ rev.total | currency: 'USD' : 'symbol' : '1.2-2' }} · {{ rev.creadoEn | isoDate }}</li>
              }
            </ul>
          </section>
        }
      </div>

      <p-dialog [header]="dialogTitle()" [visible]="dialog() !== null" (visibleChange)="dialog.set(null)" [modal]="true" [style]="{ width: 'min(32rem, 95vw)' }">
        @if (dialogError()) { <p-message severity="error" [text]="dialogError()!" role="alert" /> }
        @if (dialog() === 'aceptar') {
          <p class="muted">{{ ui.ACCEPT_HINT }}</p>
          @for (line of q.lineas; track line.id; let i = $index) {
            <div class="accept-row">
              <app-producto-label [id]="line.productoId" />
              <app-form-field [label]="ui.QUANTITY" [for]="'cot-acepta-' + i" [error]="fields.of('lineas.' + i + '.cantidad')">
                <p-inputNumber [inputId]="'cot-acepta-' + i" [formControl]="quantities()[i]" [min]="0" [max]="line.cantidad"
                  [maxFractionDigits]="4" [useGrouping]="false" />
              </app-form-field>
            </div>
          }
        } @else {
          <app-form-field [label]="ui.REASON" for="cot-motivo" [required]="true" [error]="reasonError()">
            <textarea id="cot-motivo" pTextarea [formControl]="reason" rows="3" maxlength="500" class="full"></textarea>
          </app-form-field>
        }
        <ng-template #footer>
          <p-button [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="dialog.set(null)" />
          <p-button [label]="ui.CONFIRM" [loading]="acting() !== null" (onClick)="submitDialog()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.25rem; }
    .muted { color: var(--p-text-muted-color); font-weight: 400; }
    .block { display: block; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .summary { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0.75rem; margin: 0; }
    .summary dt { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .summary dd { margin: 0; }
    .wide { grid-column: 1 / -1; }
    .num { text-align: right; }
    .short { color: var(--p-orange-700); }
    :host-context(html.app-dark) .short { color: var(--p-orange-400); }
    .totals { margin: 0 0 0 auto; width: min(20rem, 100%); }
    .totals > div { display: flex; justify-content: space-between; }
    .totals dd { margin: 0; }
    .grand { font-weight: 600; font-size: 1.1rem; }
    .accept-row { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
    .full { width: 100%; }
  `,
})
export class CotizacionDetailPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly cotizaciones = inject(CotizacionVentaService);
  private readonly session = inject(SessionService);
  private readonly products = inject(ProductoCacheService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);

  readonly ui = COTIZACIONES_VENTA_UI;
  readonly orderUi = PEDIDOS_VENTA_UI;
  readonly common = VENTAS_UI.COMMON;
  readonly lineUi = VENTAS_UI.LINE;
  readonly documentTitle = VENTAS_UI.FORM.DOCUMENT_TYPE;
  readonly documents = TIPO_DOCUMENTO_LABELS;
  readonly labels = COTIZACION_VENTA_ESTADO_LABELS;
  readonly severities = COTIZACION_VENTA_ESTADO_SEVERITY;

  readonly quote = signal<CotizacionVenta | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly acting = signal<AccionCotizacionVenta | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly printing = signal(false);
  readonly dialog = signal<Dialog>(null);
  readonly dialogError = signal<string | null>(null);
  readonly reason = new FormControl('', { nonNullable: true });
  private readonly injector = inject(Injector);
  readonly fields = serverFieldErrors([this.reason]);
  private readonly tried = signal(false);
  readonly quantities = signal<FormControl<number | null>[]>([]);

  readonly manages = computed(() => this.session.can('ventas.cotizacion.gestionar'));
  readonly canSell = computed(() => this.session.can('ventas.venta.crear'));
  readonly canOrder = computed(() => {
    const q = this.quote();
    return !!q && q.estado === 'ACEPTADA' && !q.ventaId && !q.pedidoId && this.session.can('ventas.pedido.gestionar');
  });
  readonly canVoid = computed(() => {
    const q = this.quote();
    return !!q && !q.ventaId && ['BORRADOR', 'ENVIADA', 'ACEPTADA', 'VENCIDA'].includes(q.estado);
  });
  readonly accepted = computed(() => this.quote()?.lineas.some(l => l.cantidadAceptada !== null) ?? false);
  readonly registerName = computed(() => establishmentName(this.quote()?.puntoVenta) || this.common.NO_VALUE);
  readonly dialogTitle = computed(() => {
    const open = this.dialog();
    return open === 'aceptar' ? this.ui.ACCEPT_TITLE : open === 'anular' ? this.ui.VOID_TITLE : this.ui.REJECT_TITLE;
  });

  private id = 0;
  // The same key retries the same command; a finished one starts over.
  private keys = new Map<string, string>();

  constructor() {
    // Copying navigates to another quote within the same component.
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.id = Number(params.get('id'));
      this.keys = new Map();
      this.load();
    });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.actionError.set(null);
    this.cotizaciones.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: quote => {
        this.show(quote);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.status === 404 ? this.ui.NOT_FOUND
          : err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  private show(quote: CotizacionVenta): void {
    this.quote.set(quote);
    this.products.ensure(quote.lineas.map(l => l.productoId));
  }

  short(line: LineaCotizacionVenta): boolean {
    return line.disponible !== null && line.disponible < line.cantidadBase && !this.quote()?.ventaId;
  }

  openAccept(): void {
    this.quantities.set(this.quote()!.lineas.map(l => new FormControl<number | null>(l.cantidad)));
    this.dialogError.set(null);
    this.fields.clear();
    this.dialog.set('aceptar');
  }

  openReason(dialog: 'rechazar' | 'anular'): void {
    this.reason.reset('');
    this.dialogError.set(null);
    this.tried.set(false);
    this.fields.clear();
    this.dialog.set(dialog);
  }

  submitDialog(): void {
    const action = this.dialog();
    if (!action) return;
    if (action === 'aceptar') {
      const lineas = this.quote()!.lineas.map((l, i) => ({ lineaId: l.id, cantidad: this.quantities()[i].value ?? 0 }));
      if (lineas.every(l => !l.cantidad)) { this.dialogError.set(this.ui.ACCEPT_NOTHING); return; }
      this.run('aceptar', { lineas });
      return;
    }
    const motivo = this.reason.value.trim();
    if (!motivo) { this.tried.set(true); focusFirstError(this.injector); return; }
    this.run(action, { motivo });
  }

  reasonError(): string | null {
    return this.fields.of('motivo') ?? (this.tried() && !this.reason.value.trim() ? this.ui.REASON_REQUIRED : null);
  }

  run(action: AccionCotizacionVenta, body: unknown = {}): void {
    const attempt = `${action}:${JSON.stringify(body)}`;
    const key = this.keys.get(attempt) ?? crypto.randomUUID();
    this.keys.set(attempt, key);
    this.acting.set(action);
    this.actionError.set(null);
    this.cotizaciones.ejecutar(this.id, action, body, key).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: quote => {
        this.acting.set(null);
        this.dialog.set(null);
        this.keys.delete(attempt);
        this.toast.add({ severity: 'success', summary: action === 'pedido' ? this.orderUi.QUOTE_ORDERED : this.ui.DONE[action] });
        if (action === 'copiar') { void this.router.navigate(['/ventas/cotizaciones', quote.id]); return; }
        this.show(quote);
      },
      error: (err: UiError) => {
        this.acting.set(null);
        const detail = serverDetail(err);
        const message = err.status === 403 ? forbiddenText(err, detail || this.common.FORBIDDEN_HINT)
          : detail || (err.userMessage ?? this.ui.LOAD_ERROR);
        if (!this.dialog()) { this.actionError.set(message); return; }
        const shown = this.fields.show(err) && (this.dialog() === 'aceptar' || this.fields.of('motivo') !== null);
        this.dialogError.set(shown ? FORM_UI.ERRORS.CHECK_FIELDS : message);
        if (shown) focusFirstError(this.injector);
      },
    });
  }

  print(): void {
    // Opened synchronously so the browser does not treat the async navigation as a blocked popup.
    const target = window.open('', '_blank');
    this.printing.set(true);
    this.actionError.set(null);
    this.cotizaciones.pdf(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.printing.set(false);
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        if (target) { target.location.href = url; } else { window.open(url, '_blank'); }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => {
        target?.close();
        this.printing.set(false);
        this.actionError.set(this.ui.PRINT_ERROR);
      },
    });
  }

  edit(): void { void this.router.navigate(['/ventas/cotizaciones', this.id, 'editar']); }
  openSale(saleId: number): void { void this.router.navigate(['/ventas/ventas', saleId]); }
  openOrder(orderId: number): void { void this.router.navigate(['/ventas/pedidos', orderId]); }
  back(): void { void this.router.navigate(['/ventas/cotizaciones']); }
}
