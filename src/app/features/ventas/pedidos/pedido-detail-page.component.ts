import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { Observable } from 'rxjs';
import {
  PEDIDOS_VENTA_UI, PEDIDO_VENTA_ESTADO_LABELS, PEDIDO_VENTA_ESTADO_SEVERITY, TIPO_DOCUMENTO_LABELS, VENTAS_UI, VENTA_ESTADO_LABELS,
  VENTA_ESTADO_SEVERITY, COTIZACIONES_VENTA_UI,
} from '@core/constants';
import { EntregaLineaRequest, PedidoVenta } from '@core/models';
import { PedidoVentaService, ProductoCacheService, SessionService } from '@core/services';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { establishmentName } from '../ventas/registers';
import { UiError, errorText, longDateTime } from '../ventas/venta-utils';
import { PedidoEntregaDialogComponent } from './pedido-entrega-dialog.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

type Busy = 'confirmar' | 'cancelar' | 'cerrar' | 'entregar' | null;

@Component({
  selector: 'app-pedido-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, DialogModule, MessageModule, ProgressSpinnerModule,
    TableModule, TagModule, TextareaModule, ToastModule, CurrencyPipe, DecimalPipe, IsoDatePipe, BodegaLabelComponent,
    ProductoLabelComponent, TerceroLabelComponent, PedidoEntregaDialogComponent, RequiereDirective, RequiereDeshabilitarDirective,
    FormFieldComponent],
  template: `
    <p-toast />
    <p-confirmDialog />
    <div class="page-header">
      <div>
        <h1>@if (order(); as o) { {{ o.numero }} <p-tag [value]="labels[o.estado]" [severity]="severities[o.estado]" /> }</h1>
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
    } @else if (order(); as o) {
      <div class="stack">
        @if (actionError()) { <p-message severity="error" [text]="actionError()!" role="alert" /> }
        @if (held(); as h) { <p-message [severity]="h.severity" [text]="h.text" role="status" /> }
        @if (draftDelivery(); as draft) { <p-message severity="warn" [text]="ui.DRAFT_DELIVERY(draft.numero)" role="alert" /> }

        <div class="actions" role="group" [attr.aria-label]="common.ACTIONS">
          @if (o.estado === 'BORRADOR') {
            <p-button *appRequiere="'ventas.pedido.gestionar'" [label]="ui.CONFIRM" icon="pi pi-check" [loading]="busy() === 'confirmar'"
              [disabled]="busy() !== null" (onClick)="askConfirm()" />
            <p-button *appRequiere="'ventas.pedido.gestionar'" [label]="ui.EDIT" icon="pi pi-pencil" severity="secondary" (onClick)="edit()" />
          }
          @if (canDeliver()) {
            @if (draftDelivery(); as draft) {
              <p-button [label]="ui.FINISH_DELIVERY(draft.numero)" icon="pi pi-truck" [loading]="busy() === 'entregar'"
                [disabled]="busy() !== null" (onClick)="deliver()" />
            } @else {
              <p-button [label]="ui.DELIVER" icon="pi pi-truck" [disabled]="busy() !== null" (onClick)="delivering.set(true)" />
            }
          }
          @if (canReserve()) {
            <p-button *appRequiere="'ventas.pedido.gestionar'" [label]="ui.RESERVE_AGAIN" icon="pi pi-refresh" severity="secondary"
              [outlined]="true" [loading]="busy() === 'confirmar'" [disabled]="busy() !== null" (onClick)="confirmOrder()" />
          }
          @if (canClose()) {
            <p-button appRequiereDeshabilitar="ventas.pedido.cerrar" [label]="ui.CLOSE_ORDER" icon="pi pi-lock" severity="secondary"
              [outlined]="true" [disabled]="busy() !== null" (onClick)="openReason('cerrar')" />
          }
          @if (canCancel()) {
            <p-button *appRequiere="'ventas.pedido.gestionar'" [label]="ui.CANCEL_ORDER" icon="pi pi-times" severity="danger"
              [outlined]="true" [disabled]="busy() !== null" (onClick)="openReason('cancelar')" />
          }
        </div>

        <dl class="summary">
          <div><dt>{{ ui.CUSTOMER }}</dt><dd><app-tercero-label [id]="o.clienteId" /></dd></div>
          <div><dt>{{ ui.DATE }}</dt><dd>{{ o.fecha | isoDate }}</dd></div>
          <div><dt>{{ ui.DOCUMENT }}</dt><dd>{{ documents[o.tipoDocumento] }}</dd></div>
          <div><dt>{{ ui.TERMS }}</dt><dd>{{ terms[o.condicion] }}</dd></div>
          <div><dt>{{ ui.WAREHOUSE }}</dt><dd><app-bodega-label [id]="o.bodegaId" /></dd></div>
          <div><dt>{{ ui.REGISTER }}</dt><dd>{{ registerName() }}</dd></div>
          <div><dt>{{ ui.SELLER }}</dt><dd>{{ o.vendedorNombre ?? common.NO_VALUE }}</dd></div>
          @if (o.cotizacionId) {
            <div><dt>{{ ui.QUOTE }}</dt><dd><a [routerLink]="['/ventas/cotizaciones', o.cotizacionId]">{{ o.cotizacionNumero }}</a></dd></div>
          }
          @if (o.motivo) { <div class="wide"><dt>{{ ui.REASON }}</dt><dd>{{ o.motivo }}</dd></div> }
          <div class="wide"><dt>{{ ui.NOTES }}</dt><dd>{{ o.observaciones || common.NO_VALUE }}</dd></div>
        </dl>

        <section class="surface-panel" aria-labelledby="pv-lines">
          <h2 id="pv-lines">{{ ui.LINES }}</h2>
          <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr>
                <th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.ORDERED }}</th><th class="num">{{ ui.IN_SALE }}</th>
                <th class="num">{{ ui.DISPATCHED }}</th><th class="num">{{ ui.RETURNED }}</th><th class="num">{{ ui.CANCELLED_QTY }}</th>
                <th class="num">{{ ui.PENDING }}</th><th class="num">{{ ui.APARTADO }}</th><th class="num">{{ ui.PRICE }}</th>
                <th class="num">{{ ui.AMOUNT }}</th>
              </tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td><app-producto-label [id]="row.productoId" /><small class="muted block">{{ row.unidadNombre }}</small></td>
                <td class="num">{{ row.cantidad | number: '1.0-4' }}</td>
                <td class="num">{{ row.step?.enVenta ?? 0 | number: '1.0-4' }}</td>
                <td class="num">{{ row.step?.despachada ?? 0 | number: '1.0-4' }}</td>
                <td class="num">{{ row.step?.devuelta ?? 0 | number: '1.0-4' }}</td>
                <td class="num">{{ row.step?.cancelada ?? 0 | number: '1.0-4' }}</td>
                <td class="num"><strong>{{ row.step?.pendiente ?? 0 | number: '1.0-4' }}</strong></td>
                <td class="num">
                  @if (row.step?.apartada === null || row.step?.apartada === undefined) { {{ common.NO_VALUE }} }
                  @else { {{ row.step.apartada | number: '1.0-4' }} }
                </td>
                <td class="num">{{ row.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
                <td class="num">{{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              </tr>
            </ng-template>
          </p-table>
          <dl class="totals">
            @if (o.tipoDocumento === '03') {
              <div><dt>{{ ui.SUBTOTAL }}</dt><dd>{{ o.subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div><dt>{{ ui.VAT }}</dt><dd>{{ o.iva | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            }
            <div class="grand"><dt>{{ ui.TOTAL }}</dt><dd>{{ o.total | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          </dl>
        </section>

        <section class="surface-panel" aria-labelledby="pv-deliveries">
          <h2 id="pv-deliveries">{{ ui.DELIVERIES }}</h2>
          @if (deliveries().length) {
            <ul class="deliveries">
              @for (entry of deliveries(); track entry.ventaId) {
                <li>
                  <a [routerLink]="['/ventas/ventas', entry.ventaId]">{{ entry.numero }}</a>
                  <span>{{ entry.fecha | isoDate }}</span>
                  <p-tag [value]="entry.label" [severity]="entry.severity" />
                  <span>{{ entry.total | currency: 'USD' : 'symbol' : '1.2-2' }}</span>
                </li>
              }
            </ul>
          } @else { <p class="muted">{{ ui.NO_DELIVERIES }}</p> }
        </section>
      </div>

      @if (delivering()) {
        <app-pedido-entrega-dialog [order]="o" [sending]="busy() === 'entregar'" [failure]="deliveryError()" [rejected]="deliveryFailure()"
          (deliver)="deliver($event)" (closed)="closeDelivery()" />
      }

      <p-dialog [header]="reasonDialog() === 'cerrar' ? ui.CLOSE_ORDER : ui.CANCEL_ORDER" [visible]="reasonDialog() !== null"
        (visibleChange)="reasonDialog.set(null)" [modal]="true" styleClass="dialog-sm">
        <p class="muted">{{ reasonDialog() === 'cerrar' ? ui.CLOSE_HINT : ui.CANCEL_HINT }}</p>
        @if (dialogError()) { <p-message severity="error" [text]="dialogError()!" role="alert" /> }
        <app-form-field [label]="ui.REASON" for="pv-motivo" [required]="true" [error]="reasonError()">
          <textarea id="pv-motivo" pTextarea class="full" rows="3" maxlength="500" [formControl]="reason"></textarea>
        </app-form-field>
        <ng-template #footer>
          <p-button type="button" [label]="ui.DIALOG_DISMISS" severity="secondary" [text]="true" (onClick)="reasonDialog.set(null)" />
          <p-button type="button" [label]="ui.DIALOG_CONFIRM" [loading]="busy() !== null" (onClick)="submitReason()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.25rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .summary { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0.75rem; margin: 0; }
    .summary dt { color: var(--p-text-muted-color); font-size: 0.875rem; }
    .summary dd { margin: 0; }
    .wide { grid-column: 1 / -1; }
    .muted { color: var(--p-text-muted-color); }
    .block { display: block; }
    .num { text-align: right; white-space: nowrap; }
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .totals { margin: 1rem 0 0 auto; width: min(20rem, 100%); }
    .totals > div { display: flex; justify-content: space-between; }
    .totals dd { margin: 0; }
    .grand { font-weight: 600; font-size: 1.1rem; }
    .deliveries { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
    .deliveries li { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
    .full { width: 100%; }
  `,
})
export class PedidoDetailPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly pedidos = inject(PedidoVentaService);
  private readonly products = inject(ProductoCacheService);
  private readonly session = inject(SessionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);

  readonly ui = PEDIDOS_VENTA_UI;
  readonly common = VENTAS_UI.COMMON;
  readonly labels = PEDIDO_VENTA_ESTADO_LABELS;
  readonly severities = PEDIDO_VENTA_ESTADO_SEVERITY;
  readonly documents = TIPO_DOCUMENTO_LABELS;
  readonly terms = COTIZACIONES_VENTA_UI.TERMS_LABELS;

  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly order = signal<PedidoVenta | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal<Busy>(null);
  readonly actionError = signal<string | null>(null);
  readonly delivering = signal(false);
  readonly deliveryError = signal<string | null>(null);
  readonly reasonDialog = signal<'cancelar' | 'cerrar' | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly reason = new FormControl('', { nonNullable: true });
  private readonly injector = inject(Injector);
  private readonly reasonFields = serverFieldErrors([this.reason]);
  private readonly tried = signal(false);
  readonly deliveryFailure = signal<unknown>(null);
  // A retry of the same delivery reuses the key, so it never creates two sales.
  private attempt = { body: '', key: '' };

  private readonly open = computed(() => {
    const state = this.order()?.estado;
    return state === 'CONFIRMADO' || state === 'PARCIAL';
  });
  private readonly pending = computed(() => (this.order()?.avance ?? []).some(a => a.pendiente > 0));
  private readonly delivered = computed(() => (this.order()?.entregas ?? []).some(e => e.estado !== 'ANULADA'));
  readonly draftDelivery = computed(() => this.order()?.entregas.find(e => e.estado === 'BORRADOR') ?? null);
  readonly canDeliver = computed(() => this.open() && (this.pending() || this.draftDelivery() !== null)
    && this.session.can('ventas.pedido.gestionar') && this.session.can('ventas.venta.crear') && this.session.can('ventas.venta.confirmar'));
  readonly canReserve = computed(() => this.open() && this.order()?.apartado !== 'APARTADA' && this.pending());
  readonly canClose = computed(() => this.open() && this.pending() && this.delivered());
  readonly canCancel = computed(() => {
    const state = this.order()?.estado;
    return (state === 'BORRADOR' || this.open() || state === 'ATENDIDO') && !this.delivered();
  });
  readonly registerName = computed(() => establishmentName(this.order()?.puntoVenta) || this.common.NO_VALUE);
  readonly held = computed((): { severity: 'info' | 'warn'; text: string } | null => {
    const order = this.order();
    if (!order) return null;
    if (order.apartado === 'EN_DUDA') return { severity: 'warn', text: this.ui.HELD_DOUBT };
    if (!this.open() || !this.pending()) return null;
    if (order.apartado === 'VENCIDA') return { severity: 'warn', text: this.ui.HELD_EXPIRED(longDateTime(order.reservaVenceEn!)) };
    if (order.apartado !== 'APARTADA') return { severity: 'warn', text: this.ui.HELD_NONE };
    return order.reservaVenceEn ? { severity: 'info', text: this.ui.HELD_UNTIL(longDateTime(order.reservaVenceEn)) } : null;
  });
  readonly rows = computed(() => {
    const order = this.order();
    const steps = new Map((order?.avance ?? []).map(a => [a.lineaId, a]));
    return (order?.lineas ?? []).map(line => ({ ...line, step: steps.get(line.id) }));
  });
  readonly deliveries = computed(() => (this.order()?.entregas ?? []).map(e => ({
    ...e, label: VENTA_ESTADO_LABELS[e.estado], severity: VENTA_ESTADO_SEVERITY[e.estado],
  })));

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.pedidos.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => { this.show(order); this.loading.set(false); },
      error: (err: UiError) => {
        this.loadError.set(err.status === 404 ? this.ui.NOT_FOUND : errorText(err, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  askConfirm(): void {
    this.confirmation.confirm({
      header: this.order()!.numero, message: this.ui.CONFIRM_QUESTION, icon: 'pi pi-question-circle',
      acceptLabel: this.ui.CONFIRM, rejectLabel: this.ui.DIALOG_DISMISS, accept: () => this.confirmOrder(),
    });
  }

  confirmOrder(): void {
    const wasDraft = this.order()?.estado === 'BORRADOR';
    this.send('confirmar', this.pedidos.confirmar(this.id), wasDraft ? this.ui.CONFIRMED : this.ui.RESERVED);
  }

  openReason(dialog: 'cancelar' | 'cerrar'): void {
    this.reason.reset('');
    this.dialogError.set(null);
    this.tried.set(false);
    this.reasonFields.clear();
    this.reasonDialog.set(dialog);
  }

  submitReason(): void {
    const action = this.reasonDialog();
    if (!action) return;
    const motivo = this.reason.value.trim();
    if (!motivo) { this.tried.set(true); focusFirstError(this.injector); return; }
    this.send(action, action === 'cancelar' ? this.pedidos.cancelar(this.id, motivo) : this.pedidos.cerrar(this.id, motivo),
      action === 'cancelar' ? this.ui.CANCELLED : this.ui.CLOSED);
  }

  reasonError(): string | null {
    return this.reasonFields.of('motivo') ?? (this.tried() && !this.reason.value.trim() ? this.ui.REASON_REQUIRED : null);
  }

  deliver(lines?: EntregaLineaRequest[]): void {
    const body = JSON.stringify(lines ?? null);
    if (body !== this.attempt.body) this.attempt = { body, key: crypto.randomUUID() };
    const before = new Set(this.order()!.entregas.map(e => e.ventaId));
    this.busy.set('entregar');
    this.actionError.set(null);
    this.deliveryError.set(null);
    this.deliveryFailure.set(null);
    this.pedidos.entregar(this.id, this.attempt.key, lines).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.busy.set(null);
        this.delivering.set(false);
        this.attempt = { body: '', key: '' };
        this.show(order);
        const created = order.entregas.find(e => !before.has(e.ventaId));
        this.toast.add({ severity: 'success', summary: created ? this.ui.DELIVERED(created.numero) : this.ui.DELIVERED_GENERIC });
      },
      error: (err: UiError) => {
        this.busy.set(null);
        const message = errorText(err, this.ui.LOAD_ERROR);
        if (this.delivering()) {
          this.deliveryError.set(message);
          this.deliveryFailure.set(err);
        } else {
          this.actionError.set(message);
        }
        // The sale may have been left as a draft: the reload shows it.
        this.refresh();
      },
    });
  }

  closeDelivery(): void {
    this.delivering.set(false);
    this.deliveryError.set(null);
  }

  edit(): void { void this.router.navigate(['/ventas/pedidos', this.id, 'editar']); }
  back(): void { void this.router.navigate(['/ventas/pedidos']); }

  private send(kind: Busy, request: Observable<PedidoVenta>, done: string): void {
    this.busy.set(kind);
    this.actionError.set(null);
    this.dialogError.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.busy.set(null);
        this.reasonDialog.set(null);
        this.show(order);
        this.toast.add({ severity: 'success', summary: done });
      },
      error: (err: UiError) => {
        this.busy.set(null);
        const message = errorText(err, this.ui.LOAD_ERROR);
        if (this.reasonDialog()) {
          if (this.reasonFields.show(err) && this.reasonFields.of('motivo')) focusFirstError(this.injector);
          else this.dialogError.set(message);
          return;
        }
        this.actionError.set(message);
        this.refresh();
      },
    });
  }

  private refresh(): void {
    this.pedidos.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => this.show(order),
      error: () => undefined,
    });
  }

  private show(order: PedidoVenta): void {
    this.order.set(order);
    this.products.ensure(order.lineas.map(l => l.productoId));
  }
}
