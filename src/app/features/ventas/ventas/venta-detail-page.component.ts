import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { VENTAS_VENDEDOR_UI, PROMOCIONES_UI } from '@core/constants';
import { PEDIDOS_VENTA_UI, COTIZACIONES_VENTA_UI, DTE_STATUS_LABELS, DTE_STATUS_SEVERITY, TIPO_DOCUMENTO_LABELS, VENTAS_CREDITO_UI, VENTAS_DEVOLUCION_UI, VENTAS_UI } from '@core/constants';
import { LineaVenta, Venta } from '@core/models';
import { catchError, forkJoin, map, of } from 'rxjs';
import { lineIssues } from './line-checks';
import { baseEquivalence, optionBody, optionKey, quantityText } from '@core/utils/unidad-opcion';
import {
  AccionVenta, EquivalenciaCacheService, ProductoCacheService, SessionService, VentaService,
} from '@core/services';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { DtePrintComponent } from '@shared/components/dte-print/dte-print.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { VentaEstadoTagComponent } from './venta-estado-tag.component';
import { VentaCobrosComponent } from './venta-cobros.component';
import { VentaCreditoComponent } from './venta-credito.component';
import { VentaMargenComponent } from './venta-margen.component';
import { VentaVendedorComponent } from './venta-vendedor.component';
import { VentaNotasComponent } from './venta-notas.component';
import { VentaDevolucionComponent } from './venta-devolucion.component';
import { VentaFiscalComponent } from './venta-fiscal.component';
import { VentaInventarioComponent } from './venta-inventario.component';
import { VentaPreviewDialogComponent } from './venta-preview-dialog.component';
import { UiError, longDateTime, serverDetail, MARGIN_CODE, isCreditBlock } from './venta-utils';
import { CreditoPendienteService } from './credito-pendiente.service';
import { forbiddenText, readApiError } from '@core/utils/api-error';
import { establishmentName, ruleField } from './registers';

@Component({
  selector: 'app-venta-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService, EquivalenciaCacheService],
  imports: [BodegaLabelComponent, TerceroLabelComponent, RouterLink,
    ButtonModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule,
    CurrencyPipe, DecimalPipe, IsoDatePipe, VentaEstadoTagComponent, ProductoLabelComponent, DtePrintComponent,
    VentaPreviewDialogComponent, VentaInventarioComponent, VentaFiscalComponent, VentaDevolucionComponent,
    VentaNotasComponent, VentaMargenComponent, VentaVendedorComponent, VentaCobrosComponent, VentaCreditoComponent, RequiereDirective, RequiereDeshabilitarDirective,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>
          {{ ui.TITLE }}@if (sale()) { {{ sale()!.numero }} <app-venta-estado-tag [estado]="sale()!.estado" /> }
        </h1>
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
    </div>

    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (loadError()) {
      <div role="alert" class="stack">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    } @else if (sale(); as s) {
      <div class="stack">
        @if (actionError()) { <p-message severity="error" [text]="actionError()!" role="alert" /> }
        @if (marginBlocked()) {
          <p class="margin-hint" role="status">
            {{ ui.MARGIN_HINT }}
            <a *appRequiere="'ventas.margen.autorizar'" class="link" routerLink="/ventas/aprobaciones">{{ ui.GO_APPROVALS }}</a>
          </p>
        }
        @if (creditBlocked() && s.estado === 'BORRADOR') {
          <p class="margin-hint" role="status">
            @if (canAuthorize()) {
              {{ ui.CREDIT_HINT }}
              <a class="link" [routerLink]="['/finanzas/clientes', s.clienteId]"
                [queryParams]="{ referencia: s.numero, importe: s.total }" (click)="retryOnReturn()">{{ ui.GO_AUTHORIZE }}</a>
            } @else {
              {{ ui.CREDIT_OTHER(s.numero, (s.total | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}
            }
          </p>
        }
        @if (actionNotice()) { <p-message severity="warn" [text]="actionNotice()!" role="status" /> }
        @if (s.estado === 'CONFIRMADA' && (s.motivoDespacho || s.despachoIncierto)) {
          <div class="blocker" role="alert">
            <p-message severity="error" [text]="dispatchProblem()" />
            @if (!s.despachoIncierto && canFix()) {
              <div><p-button [label]="ui.FIX" icon="pi pi-wrench" (onClick)="fix()" [loading]="acting() === 'reabrir'"
                [disabled]="acting() !== null" /></div>
            }
          </div>
        }
        @if (reservation(); as r) {
          <div class="blocker" [attr.role]="r.retry ? 'alert' : 'status'">
            <p-message [severity]="r.severity" [text]="r.text" />
            @if (r.retry) {
              <div><p-button *appRequiere="'ventas.venta.confirmar'" [label]="r.retry" icon="pi pi-refresh" [loading]="acting() === 'confirmar'"
                [disabled]="acting() !== null" (onClick)="retryConfirm()" /></div>
            }
          </div>
        }
        @if (s.estado === 'BORRADOR' && blockers().length) {
          <div class="blocker" role="alert">
            <strong>{{ ui.CONFIRM_BLOCKED }}</strong>
            <ul>@for (blocker of blockers(); track blocker) { <li>{{ blocker }}</li> }</ul>
          </div>
        }
        @if (s.cxcError) { <p-message severity="warn" [text]="creditUi.RECEIVABLE_ERROR(s.cxcError)" role="status" /> }
        @if (s.condicion === 'CREDITO' && s.estado === 'BORRADOR') { <app-venta-credito [clienteId]="s.clienteId" /> }
        @if (s.estado === 'BORRADOR' && checkFailed()) { <small class="muted" role="status">{{ lineUi.CHECK_ERROR }}</small> }

        @if (s.estado === 'BORRADOR' && s.pedidoId) {
          <p-message severity="info" [text]="fromOrderText" />
        }

        <div class="actions" role="group" [attr.aria-label]="common.ACTIONS">
          @if (s.estado === 'BORRADOR') {
            @if (!s.pedidoId) {
              <p-button *appRequiere="'ventas.venta.editar'" [label]="ui.EDIT" icon="pi pi-pencil" severity="secondary" (onClick)="edit()" />
            }
            @if (!s.pedidoId) {
              <p-button *appRequiere="'ventas.venta.confirmar'" [label]="ui.CONFIRM" icon="pi pi-check" [loading]="acting() === 'confirmar'"
                [disabled]="acting() !== null || checking() || blockers().length > 0" (onClick)="ask('confirmar')" />
            }
          }
          @if (s.estado === 'CONFIRMADA') {
            <p-button *appRequiere="'ventas.venta.despachar'" [label]="ui.DISPATCH" icon="pi pi-truck" [loading]="acting() === 'despachar'"
              [disabled]="acting() !== null" (onClick)="ask('despachar')" />
          }
          @if (s.estado === 'CONFIRMADA' && !s.despachoIncierto) {
            <p-button *appRequiere="'ventas.venta.reabrir'" [label]="ui.REOPEN" icon="pi pi-undo" severity="secondary" [outlined]="true"
              [disabled]="acting() !== null" (onClick)="ask('reabrir')" />
          }
          @if (canPreview()) {
            <p-button *appRequiere="'ventas.venta.facturar'" [label]="ui.PREVIEW" icon="pi pi-eye" severity="secondary" [outlined]="true"
              [disabled]="acting() !== null" (onClick)="previewing.set(true)" />
          }
          @if (s.estado === 'DESPACHADA' && s.estadoDte !== 'RECHAZADO' && s.estadoDte !== 'INVALIDADO' && s.totalPorFacturar !== 0) {
            <p-button *appRequiere="'ventas.venta.facturar'" [label]="ui.INVOICE" icon="pi pi-receipt" [loading]="acting() === 'facturar'"
              [disabled]="acting() !== null" (onClick)="ask('facturar')" />
          }
          @if (canVoid()) {
            <p-button appRequiereDeshabilitar="ventas.venta.anular" [label]="ui.VOID" icon="pi pi-times" severity="danger" [outlined]="true"
              [loading]="acting() === 'anular'" [disabled]="acting() !== null" (onClick)="ask('anular')" />
          }
        </div>
        <dl class="summary surface-panel">
          <div><dt>{{ ui.CUSTOMER }}</dt><dd><app-tercero-label [id]="s.clienteId" /></dd></div>
          <div><dt>{{ ui.WAREHOUSE }}</dt><dd><app-bodega-label [id]="s.bodegaId" /></dd></div>
          <div><dt>{{ place.BRANCH }}</dt><dd>{{ branchName() }}</dd></div>
          <div><dt>{{ place.REGISTER }}</dt><dd>{{ registerName() }}</dd></div>
          <div><dt>{{ ui.DOCUMENT }}</dt><dd>{{ documentLabel() }}</dd></div>
          <div><dt>{{ sellerLabel }}</dt><dd><app-venta-vendedor [sale]="s" (changed)="refresh()" /></dd></div>
          <div><dt>{{ ui.DATE }}</dt><dd>{{ s.fecha | isoDate }}</dd></div>
          @if (s.condicion) { <div><dt>{{ creditUi.CONDITION }}</dt><dd>{{ terms[s.condicion] }}</dd></div> }
          @if (s.cotizacionId) {
            <div><dt>{{ quoteLabel }}</dt><dd><a [routerLink]="['/ventas/cotizaciones', s.cotizacionId]">{{ s.cotizacionNumero }}</a></dd></div>
          }
          @if (s.pedidoId) {
            <div><dt>{{ orderLabel }}</dt><dd><a [routerLink]="['/ventas/pedidos', s.pedidoId]">{{ s.pedidoNumero }}</a></dd></div>
          }
          @if (s.despachadaEn) { <div><dt>{{ ui.DISPATCHED_AT }}</dt><dd>{{ s.despachadaEn | isoDate }}</dd></div> }
          <div class="wide"><dt>{{ ui.NOTES }}</dt><dd>{{ s.observaciones || common.NO_VALUE }}</dd></div>
        </dl>

        <section class="surface-panel" aria-labelledby="ve-det-lines">
          <h2 id="ve-det-lines">{{ ui.LINES }}</h2>
          <p-table [value]="s.lineas" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr>
                <th>{{ ui.COLUMNS.PRODUCT }}</th>
                <th class="num">{{ ui.COLUMNS.QUANTITY }}</th>
                <th class="num">{{ ui.COLUMNS.PRICE }}</th>
                <th class="num">{{ ui.COLUMNS.DISCOUNT }}</th>
                <th class="num">{{ ui.COLUMNS.AMOUNT }}</th>
              </tr>
            </ng-template>
            <ng-template #body let-line>
              <tr>
                <td><app-producto-label [id]="line.productoId" />
                  @if (chosenLot(line); as lot) { <small class="muted promo">{{ lot }}</small> }
                  @for (promo of line.promociones ?? []; track promo.promocionId) {
                    <small class="promo">{{ promoUi.PROMOTION(promo.nombre, (promo.descuento | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}</small>
                  }
                  @if (line.componentes?.length) {
                    <small class="muted promo">{{ promoUi.COMPONENTS }}
                      @for (part of line.componentes; track part.productoId) { {{ part.cantidad | number: '1.0-4' }} × {{ part.sku ?? part.nombre }}{{ $last ? '' : ',' }} }
                    </small>
                  }
                </td>
                <td class="num">{{ quantityText(line.cantidad, line.unidadNombre) }}
                  @if (equivalence(line); as text) { <small class="muted promo">{{ text }}</small> }
                  @if (line.cantidadDevuelta) {
                    <small class="promo">{{ returnUi.RETURNED((line.cantidadDevuelta | number: '1.0-4') ?? '') }}</small>
                  }
                </td>
                <td class="num">{{ line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
                <td class="num">
                  @if (line.tipoDescuento === 'PORCENTAJE') {
                    {{ ui.PERCENT_DISCOUNT((line.descuentoPorcentaje | number: '1.0-4') ?? '', (line.descuento | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}
                    @if (line.descuentoPromocion) {
                      <small class="muted promo">{{ ui.PROMOTION_DISCOUNT((line.descuentoPromocion | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}</small>
                    }
                  } @else {
                    {{ (line.descuento ?? 0) + (line.descuentoPromocion ?? 0) | currency: 'USD' : 'symbol' : '1.2-2' }}
                  }
                </td>
                <td class="num">{{ line.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              </tr>
            </ng-template>
            <ng-template #emptymessage>
              <tr><td colspan="5" class="empty-msg">{{ ui.LINES_EMPTY }}</td></tr>
            </ng-template>
          </p-table>

          <dl class="totals" [attr.aria-label]="ui.TOTALS">
            @if (s.cupon) { <div><dt>{{ promoUi.COUPON }}</dt><dd>{{ s.cupon }}</dd></div> }
            @if (s.ahorro) { <div><dt>{{ promoUi.SAVINGS }}</dt><dd>{{ s.ahorro | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
            @if (s.exento) { <div><dt>{{ promoUi.EXEMPT }}</dt><dd>{{ s.exento | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
            @if (s.noSujeto) { <div><dt>{{ promoUi.NOT_SUBJECT }}</dt><dd>{{ s.noSujeto | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
            <div><dt>{{ ui.SUBTOTAL }}</dt><dd>{{ s.subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ ui.VAT }}</dt><dd>{{ s.iva | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div class="grand"><dt>{{ ui.TOTAL }}</dt><dd>{{ s.total | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            @if (s.totalPorFacturar !== undefined && s.totalPorFacturar !== s.total) {
              <div><dt>{{ returnUi.TO_INVOICE }}</dt><dd>{{ s.totalPorFacturar | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            }
          </dl>
        </section>

        <app-venta-margen [sale]="s" (approved)="refresh()" />

        @if (s.cerradaEn) { <p-message severity="info" [text]="closedText()" /> }
        @if (canSeeReturns()) {
          <app-venta-devolucion [sale]="s" (closed)="returned($event)" (stale)="refresh()" />
        }

        @if (showNotes()) {
          <app-venta-notas [sale]="s" (moved)="refresh()" />
        }
        @if (showPayments()) {
          <app-venta-cobros [sale]="s" (charged)="refresh()" />
        }

        @if (s.respaldoEstado === 'PENDIENTE') {
          <div class="blocker" role="status">
            <p-message severity="warn" [text]="promoUi.BACKUP_PENDING + ' ' + (s.respaldoError ?? '')" />
            <div><p-button *appRequiere="'ventas.venta.respaldar'" [label]="promoUi.BACKUP_RETRY" icon="pi pi-refresh" severity="secondary" [outlined]="true"
              [loading]="backingUp()" (onClick)="retryBackup()" /></div>
          </div>
        } @else if (s.respaldoEstado === 'REGISTRADO') {
          <small class="muted">{{ promoUi.BACKUP_DONE }}</small>
        }

        @if (s.estado !== 'BORRADOR' || s.reservaEstado) {
          <app-venta-inventario [sale]="s" />
        }

        <section class="surface-panel" aria-labelledby="ve-det-fiscal">
          <h2 id="ve-det-fiscal">{{ ui.FISCAL_TITLE }}</h2>
          @if (s.codigoGeneracion || s.estadoDte) {
            <dl class="summary surface-panel">
              <div><dt>{{ ui.GENERATION_CODE }}</dt><dd class="mono">{{ s.codigoGeneracion || common.NO_VALUE }}</dd></div>
              <div><dt>{{ ui.CONTROL_NUMBER }}</dt><dd class="mono">{{ s.numeroControl || common.NO_VALUE }}</dd></div>
              <div>
                <dt>{{ ui.DTE_STATE }}</dt>
                <dd>
                  @if (s.estadoDte) {
                    <p-tag [value]="dteLabel()" [severity]="dteSeverity()" />
                  } @else { {{ common.NO_VALUE }} }
                </dd>
              </div>
              @if (s.facturadaEn) { <div><dt>{{ ui.INVOICED_AT }}</dt><dd>{{ s.facturadaEn | isoDate }}</dd></div> }
            </dl>
            @if (s.codigoGeneracion) {
              <div class="pdf-row">
                <p-button [label]="ui.VIEW_PDF" icon="pi pi-file-pdf" severity="secondary" [outlined]="true"
                  [loading]="pdfLoading()" (onClick)="openPdf(s.codigoGeneracion)" />
                @if (s.estado === 'FACTURADA') {
                  <app-dte-print [code]="s.codigoGeneracion" [justIssued]="justInvoiced()" />
                }
                @if (pdfNotice()) { <small class="muted" role="status">{{ pdfNotice() }}</small> }
              </div>
            }
          } @else {
            <p class="muted">{{ ui.FISCAL_EMPTY }}</p>
          }
          @if ((s.estadoDte || s.estado === 'DESPACHADA') && canSeeFiscal()) {
            <app-venta-fiscal [sale]="s" (changed)="reissued($event)" (stale)="refresh()" />
          }
        </section>
      </div>
      @if (previewing()) {
        <app-venta-preview-dialog [saleId]="s.id" [draft]="s.estado === 'BORRADOR'"
          [canInvoice]="s.estado === 'DESPACHADA'" (invoice)="invoiceFromPreview()" (closed)="previewing.set(false)" />
      }
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.25rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .blocker { display: flex; flex-direction: column; gap: 0.5rem; }
    .blocker ul { margin: 0; padding-left: 1.25rem; color: var(--danger-text); }
    .muted { color: var(--p-text-muted-color); }
    .mono { font-family: var(--p-font-family-mono, monospace); word-break: break-all; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; margin: 0; }
    .summary dt { font-size: 0.875rem; color: var(--p-text-muted-color); }
    .summary dd { margin: 0.2rem 0 0; }
    .summary .wide { grid-column: 1 / -1; }
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .num { text-align: right; white-space: nowrap; }
    .promo { display: block; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    .totals { margin: 1rem 0 0 auto; width: min(20rem, 100%); display: flex; flex-direction: column; gap: 0.35rem; }
    .totals > div { display: flex; justify-content: space-between; gap: 1rem; }
    .totals dd { margin: 0; }
    .totals .grand { font-size: 1.1rem; font-weight: 600; border-top: 1px solid var(--p-content-border-color); padding-top: 0.5rem; }
    .pdf-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-top: 1rem; }
  `,
})
export class VentaDetailPageComponent {
  readonly quoteLabel = COTIZACIONES_VENTA_UI.FROM_QUOTE;
  readonly orderLabel = PEDIDOS_VENTA_UI.ENTRY_LABEL;
  readonly fromOrderText = PEDIDOS_VENTA_UI.FINISH_FROM_ORDER;
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly productCache = inject(ProductoCacheService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);
  readonly session = inject(SessionService);
  private readonly units = inject(EquivalenciaCacheService);
  readonly quantityText = quantityText;

  readonly ui = VENTAS_UI.DETAIL;
  readonly common = VENTAS_UI.COMMON;
  readonly lineUi = VENTAS_UI.LINE;
  private readonly lotUi = VENTAS_UI.LOTS;
  readonly promoUi = PROMOCIONES_UI.SALE;
  readonly backingUp = signal(false);

  retryBackup(): void {
    this.backingUp.set(true);
    this.ventas.respaldar(this.saleId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => { this.backingUp.set(false); this.sale.set(sale); },
      error: (err: UiError) => { this.backingUp.set(false); this.actionError.set(serverDetail(err) || (err.userMessage ?? this.ui.ACTION_ERROR)); },
    });
  }

  private readonly saleId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly sale = signal<Venta | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly acting = signal<AccionVenta | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly marginBlocked = signal(false);
  readonly creditBlocked = signal(false);
  private readonly pendingCredit = inject(CreditoPendienteService);
  readonly canAuthorize = computed(() =>
    this.session.can('finanzas.credito.autorizar') && this.session.can('finanzas.cobrar.consultar'));
  readonly actionNotice = signal<string | null>(null);
  readonly justInvoiced = signal(false);
  readonly previewing = signal(false);
  readonly canPreview = computed(() => {
    const state = this.sale()?.estado;
    return state !== 'FACTURADA' && state !== 'ANULADA' && state !== 'REVERTIDA' && this.sale()?.totalPorFacturar !== 0;
  });
  readonly canSeeFiscal = computed(() => this.session.can('ventas.fiscal.consultar'));
  readonly canSeeReturns = computed(() => {
    const state = this.sale()?.estado;
    return this.session.can('ventas.devolucion.consultar') && (state === 'DESPACHADA' || state === 'FACTURADA' || state === 'REVERTIDA');
  });
  readonly returnUi = VENTAS_DEVOLUCION_UI;
  readonly sellerLabel = VENTAS_VENDEDOR_UI.LABEL;
  readonly creditUi = VENTAS_CREDITO_UI;
  readonly terms = COTIZACIONES_VENTA_UI.TERMS_LABELS;
  readonly showNotes = computed(() => !!this.sale()?.estadoDte && this.session.can('ventas.devolucion.consultar'));
  // Credit sales are collected in Finance; a draft has nothing to collect yet.
  readonly showPayments = computed(() => {
    const sale = this.sale();
    return !!sale && sale.condicion !== 'CREDITO' && sale.estado !== 'BORRADOR';
  });
  readonly closedText = computed(() => {
    const sale = this.sale();
    return sale?.cerradaEn ? VENTAS_DEVOLUCION_UI.CLOSED_ON(longDateTime(sale.cerradaEn), sale.motivoCierre ?? '') : '';
  });
  readonly pdfLoading = signal(false);
  readonly pdfNotice = signal<string | null>(null);

  readonly checking = signal(false);
  readonly checkFailed = signal(false);
  readonly blockers = signal<readonly string[]>([]);
  readonly dispatchProblem = computed(() => {
    const sale = this.sale();
    if (sale?.despachoIncierto) return this.ui.DISPATCH_UNKNOWN;
    return `${this.ui.DISPATCH_FAILED} ${sale?.motivoDespacho ?? ''}`;
  });

  readonly reservation = computed((): { severity: 'info' | 'warn'; text: string; retry: string | null } | null => {
    const sale = this.sale();
    if (!sale || (sale.estado !== 'BORRADOR' && sale.estado !== 'CONFIRMADA')) return null;
    // While the dispatch is in doubt only dispatching again makes sense.
    const retry = (label: string): string | null => sale.despachoIncierto ? null : label;
    if (sale.reservaEstado === 'EN_DUDA') {
      return { severity: 'warn', text: this.ui.RESERVATION_DOUBT, retry: retry(this.ui.RETRY_CONFIRM) };
    }
    if (sale.estado !== 'CONFIRMADA') return null;
    if (sale.reservaEstado !== 'APARTADA') {
      return { severity: 'warn', text: this.ui.RESERVATION_NONE, retry: retry(this.ui.RESERVE_AGAIN) };
    }
    const until = sale.reservaVenceEn;
    if (!until) return { severity: 'info', text: this.ui.RESERVATION_HELD_NO_DATE, retry: null };
    return new Date(until).getTime() > Date.now()
      ? { severity: 'info', text: this.ui.RESERVATION_HELD(longDateTime(until)), retry: null }
      : { severity: 'warn', text: this.ui.RESERVATION_EXPIRED(longDateTime(until)), retry: retry(this.ui.RESERVE_AGAIN) };
  });
  readonly canVoid = computed(() => {
    const state = this.sale()?.estado;
    return state === 'BORRADOR' || state === 'CONFIRMADA';
  });
  // Fixing reopens the sale and goes straight to the editor.
  readonly canFix = computed(() => this.session.can('ventas.venta.reabrir') && this.session.can('ventas.venta.editar'));
  readonly place = VENTAS_UI.ESTABLISHMENT;
  readonly branchName = computed(() => establishmentName(this.sale()?.sucursal));
  readonly registerName = computed(() => establishmentName(this.sale()?.puntoVenta));
  readonly documentLabel = computed(() => {
    const type = this.sale()?.tipoDocumento;
    return type ? TIPO_DOCUMENTO_LABELS[type] : '';
  });
  readonly dteLabel = computed(() => DTE_STATUS_LABELS[this.sale()?.estadoDte ?? ''] ?? this.sale()?.estadoDte ?? '');
  readonly dteSeverity = computed(() => DTE_STATUS_SEVERITY[this.sale()?.estadoDte ?? ''] ?? 'secondary');

  // One key per action until the sale changes state, so a retry after 503 or 202 reuses it and never duplicates.
  private keys = new Map<AccionVenta, string>();

  private readonly confirmations: Record<AccionVenta, { message: string; label: string; done: string; danger: boolean }> = {
    confirmar: { message: this.ui.CONFIRM_CONFIRM, label: this.ui.CONFIRM, done: this.ui.DONE_CONFIRM, danger: false },
    despachar: { message: this.ui.CONFIRM_DISPATCH, label: this.ui.DISPATCH, done: this.ui.DONE_DISPATCH, danger: false },
    facturar: { message: this.ui.CONFIRM_INVOICE, label: this.ui.INVOICE, done: this.ui.DONE_INVOICE, danger: false },
    reabrir: { message: this.ui.CONFIRM_REOPEN, label: this.ui.REOPEN, done: this.ui.DONE_REOPEN, danger: false },
    anular: { message: this.ui.CONFIRM_VOID, label: this.ui.VOID, done: this.ui.DONE_VOID, danger: true },
  };

  constructor() {
    const state = this.router.getCurrentNavigation()?.extras.state ?? history.state;
    const notice = state?.['notice'];
    const warning = state?.['warning'];
    if (typeof warning === 'string') { this.actionError.set(warning); }
    this.marginBlocked.set(state?.['margin'] === true);
    if (state?.['credit'] === true && !this.pendingCredit.get(this.saleId)) {
      this.pendingCredit.keep(this.saleId, crypto.randomUUID());
    }
    this.load(typeof notice === 'string' ? notice : undefined);
  }

  back(): void { void this.router.navigate(['/ventas/ventas']); }
  edit(): void { void this.router.navigate(['/ventas/ventas', this.saleId, 'editar']); }

  load(notice?: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ventas.obtener(this.saleId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        this.sale.set(sale);
        this.loading.set(false);
        this.resolveNames(sale);
        this.checkLines(sale);
        if (notice) { this.toast.add({ severity: 'success', summary: notice }); }
        this.resumeCredit(sale);
      },
      error: (err: UiError) => {
        this.loadError.set(this.loadMessage(err));
        this.loading.set(false);
      },
    });
  }

  ask(action: AccionVenta): void {
    const config = this.confirmations[action];
    this.confirm.confirm({
      header: this.sale()!.numero,
      message: config.message,
      icon: config.danger ? 'pi pi-exclamation-triangle' : 'pi pi-question-circle',
      acceptLabel: config.label,
      acceptButtonProps: config.danger ? { severity: 'danger' } : undefined,
      rejectLabel: config.danger ? this.ui.CONFIRM_KEEP : this.common.CANCEL,
      accept: () => this.run(action),
    });
  }

  // Repeating the confirmation only reserves what is missing, so it needs no dialog.
  retryConfirm(): void { this.run('confirmar'); }

  chosenLot(line: LineaVenta): string | null {
    const parts = [
      line.numeroLote ? this.lotUi.LOT(line.numeroLote) : null,
      line.contenedorCodigo ? this.lotUi.CONTAINER(line.contenedorCodigo) : null,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : null;
  }

  returned(sale: Venta): void {
    this.sale.set(sale);
    this.toast.add({ severity: 'success', summary: VENTAS_DEVOLUCION_UI.CLOSED });
  }

  reissued(sale: Venta): void {
    this.keys = new Map();
    this.actionError.set(null);
    this.justInvoiced.set(sale.estado === 'FACTURADA');
    this.sale.set(sale);
  }

  invoiceFromPreview(): void {
    this.previewing.set(false);
    this.ask('facturar');
  }

  // Reopening is safe to repeat and nothing left the warehouse, so it goes straight to the editor.
  fix(): void {
    this.acting.set('reabrir');
    this.ventas.ejecutar(this.saleId, 'reabrir', crypto.randomUUID()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.acting.set(null); this.edit(); },
      error: (err: UiError) => {
        this.acting.set(null);
        this.actionError.set(this.actionMessage('reabrir', err));
        this.refresh();
      },
    });
  }

  private checkLines(sale: Venta): void {
    this.blockers.set([]);
    this.checkFailed.set(false);
    if (sale.estado !== 'BORRADOR' || sale.lineas.length === 0) return;
    // The line check is only served to who can register or edit sales.
    if (!this.session.can('ventas.venta.crear') && !this.session.can('ventas.venta.editar')) return;
    this.checking.set(true);
    forkJoin(sale.lineas.map((line, index) => this.ventas.preparacion({
      productoId: line.productoId,
      ...optionBody(line),
      clienteId: sale.clienteId,
      bodegaId: sale.bodegaId,
      tipoDocumento: sale.tipoDocumento,
      fecha: sale.fecha,
    }).pipe(
      map(data => {
        const label = `Línea ${index + 1} (${data.sku ?? data.nombre}):`;
        const sellable = !data.opciones || data.opciones.some(o => optionKey(o) === optionKey(line));
        const unit = sellable ? [] : [this.lineUi.WRONG_UNIT];
        const requested = sale.lineas.filter(l => l.productoId === line.productoId)
          .reduce((sum, l) => sum + (l.cantidadBase ?? l.cantidad), 0);
        const issues = lineIssues(data, requested).filter(i => i.blocksConfirm).map(i => i.text);
        return [...unit, ...issues].map(text => `${label} ${text}`);
      }),
      catchError((err: UiError) => {
        if (err.status === 422) return of([`Línea ${index + 1}: ${this.lineUi.WRONG_UNIT}`]);
        this.checkFailed.set(true);
        return of([] as string[]);
      }),
    ))).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(results => {
      this.blockers.set(results.flat());
      this.checking.set(false);
    });
  }

  equivalence(line: LineaVenta): string | null {
    return baseEquivalence(line, this.units.baseName(line.productoId));
  }

  openPdf(code: string): void {
    // Opened synchronously so the browser does not treat the async navigation as a blocked popup.
    const target = window.open('', '_blank');
    this.pdfLoading.set(true);
    this.pdfNotice.set(null);
    this.ventas.pdf(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.pdfLoading.set(false);
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        if (target) { target.location.href = url; } else { window.open(url, '_blank'); }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (err: UiError) => {
        target?.close();
        this.pdfLoading.set(false);
        this.pdfNotice.set(err.status === 404 ? this.ui.PDF_NOT_FOUND : this.ui.PDF_ERROR);
      },
    });
  }

  retryOnReturn(): void {
    const pending = this.pendingCredit.get(this.saleId);
    if (pending) pending.retryOnReturn = true;
  }

  private resumeCredit(sale: Venta): void {
    const pending = this.pendingCredit.get(this.saleId);
    if (!pending) return;
    if (sale.estado !== 'BORRADOR') {
      this.pendingCredit.drop(this.saleId);
      this.creditBlocked.set(false);
      return;
    }
    this.creditBlocked.set(true);
    if (pending.retryOnReturn && this.session.can('ventas.venta.confirmar')) {
      pending.retryOnReturn = false;
      this.run('confirmar');
    }
  }

  private run(action: AccionVenta): void {
    const pending = action === 'confirmar' ? this.pendingCredit.get(this.saleId) : undefined;
    const key = this.keys.get(action) ?? pending?.key ?? crypto.randomUUID();
    this.keys.set(action, key);
    this.acting.set(action);
    this.actionError.set(null);
    this.actionNotice.set(null);
    this.marginBlocked.set(false);
    const reserving = action === 'confirmar' && this.sale()?.estado === 'CONFIRMADA';
    this.ventas.ejecutar(this.saleId, action, key).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        this.acting.set(null);
        this.sale.set(sale);
        this.checkLines(sale);
        if (action === 'facturar' && sale.estado !== 'FACTURADA') {
          this.actionNotice.set(this.ui.INVOICE_PENDING);
          return;
        }
        this.keys = new Map();
        if (action === 'confirmar') {
          this.pendingCredit.drop(this.saleId);
          this.creditBlocked.set(false);
        }
        this.justInvoiced.set(action === 'facturar');
        this.toast.add({ severity: 'success', summary: reserving ? this.ui.DONE_RESERVE : this.confirmations[action].done });
      },
      error: (err: UiError) => {
        this.acting.set(null);
        this.marginBlocked.set(readApiError(err).codigo === MARGIN_CODE);
        if (action === 'confirmar' && this.sale()?.condicion === 'CREDITO' && isCreditBlock(err.status, serverDetail(err))) {
          this.pendingCredit.keep(this.saleId, key);
          this.creditBlocked.set(true);
        }
        // A failed dispatch is explained by the reason stored on the sale.
        this.actionError.set(action === 'despachar' && err.status !== 403 ? null : this.actionMessage(action, err));
        if (action === 'despachar' || err.status === 409 || err.status === 422) { this.keys = new Map(); this.refresh(action, err); }
        // A lost answer can leave the reservation in doubt, which only the reloaded sale says.
        else if (action === 'confirmar') { this.refresh(); }
      },
    });
  }

  private actionMessage(action: AccionVenta, err: UiError): string {
    const detail = serverDetail(err);
    const suffix = detail ? ` (${detail})` : '';
    if (action === 'confirmar' && detail?.startsWith('Las promociones cambiaron')) { return detail; }
    // Branch and register rules already say what to do, with names.
    if (detail && ruleField(readApiError(err).codigo)) { return detail; }
    if (err.status === 503 || err.status === 504 || err.status === 0) {
      if (action === 'facturar') return this.ui.INVOICE_UNAVAILABLE;
      if (action === 'confirmar') return this.ui.CONFIRM_UNAVAILABLE;
      return action === 'anular' || action === 'reabrir' ? this.ui.RELEASE_UNAVAILABLE : this.ui.ACTION_UNAVAILABLE;
    }
    if ((err.status === 422 || (err.status === 409 && detail)) && action === 'confirmar') { return `${this.ui.CONFIRM_REJECTED} ${detail || (err.userMessage ?? '')}`; }
    if (err.status === 422 && action === 'facturar') { return this.ui.INVOICE_REJECTED + suffix; }
    if (err.status === 409) { return this.ui.ACTION_CONFLICT + suffix; }
    if (err.status === 404) { return this.ui.ACTION_NOT_FOUND + suffix; }
    if (err.status === 403) { return forbiddenText(err, this.common.FORBIDDEN_HINT); }
    return err.userMessage ?? this.ui.ACTION_ERROR + suffix;
  }

  // Reload silently so a 409 or a rejected invoice shows the current state without the page spinner.
  refresh(action?: AccionVenta, cause?: UiError): void {
    const explain = () => {
      if (action === 'despachar' && cause) { this.actionError.set(this.actionMessage(action, cause)); }
    };
    this.ventas.obtener(this.saleId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        this.sale.set(sale);
        this.checkLines(sale);
        if (!sale.motivoDespacho && !sale.despachoIncierto) { explain(); }
      },
      error: explain,
    });
  }

  private loadMessage(err: UiError): string {
    if (err.status === 404) { return this.ui.NOT_FOUND; }
    if (err.status === 403) { return forbiddenText(err, this.common.FORBIDDEN_HINT); }
    return err.userMessage ?? this.ui.LOAD_ERROR;
  }

  private resolveNames(sale: Venta): void {
    this.productCache.ensure(sale.lineas.map(l => l.productoId));
    this.units.ensure(sale.lineas.filter(l => l.factor != null && l.factor !== 1).map(l => l.productoId));
  }
}
