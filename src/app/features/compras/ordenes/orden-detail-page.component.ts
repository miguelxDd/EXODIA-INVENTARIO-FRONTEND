import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { CurrencyPipe, DatePipe, formatCurrency } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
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
import { Observable } from 'rxjs';
import { FACTURA_UI, CATALOGO_UI, COMPRAS_UI, DEVOLUCION_UI, INVENTARIO_UI, SOLICITUD_UI, COTIZACION_UI, PRECIO_UI, LINEA_UI, POLITICA_UI, CONFORMIDAD_UI } from '@core/constants';
import { CalculoOrden, CargoOrden, OrdenCompra, RecepcionResponse, DesviacionPrecio, HallazgoPolitica } from '@core/models';
import { ActivosService, ContabilidadService, CotizacionService, EquivalenciaCacheService, OrdenCompraService, ProductoCacheService, SessionService } from '@core/services';
import { baseEquivalence, quantityText } from '@core/utils/unidad-opcion';
import { RecepcionFormDialogComponent } from '../../operaciones/recepciones/recepcion-form-dialog.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { IsoDatePipe } from './iso-date.pipe';
import { OrdenAnticiposComponent } from './orden-anticipos.component';
import { OrdenRevisionesComponent } from './orden-revisiones.component';
import { OrdenCancelarDialogComponent } from './orden-cancelar-dialog.component';
import { OrdenCerrarDialogComponent } from './orden-cerrar-dialog.component';
import { OrdenDestinoComponent } from './orden-destino.component';
import { OrdenEmisionComponent } from './orden-emision.component';
import { OrdenEstadoTagComponent } from './orden-estado-tag.component';
import { OrdenRepartoComponent } from './orden-reparto.component';
import { OrdenFirmasComponent } from './orden-firmas.component';
import { OrdenHistorialComponent } from './orden-historial.component';
import { OrdenRecepcionesComponent } from '../recepciones/orden-recepciones.component';
import { OrdenRechazarDialogComponent } from './orden-rechazar-dialog.component';
import { UiError, actionFailure, isReceivable, isService, pendingText, summarizePending } from './orden-utils';
import { OrdenEvaluacionComponent } from './orden-evaluacion.component';
import { OrdenExcepcionesComponent } from './orden-excepciones.component';
import { ConformidadesListaComponent } from '../conformidades/conformidades-lista.component';
import { ConformidadRegistrarDialogComponent } from '../conformidades/conformidad-registrar-dialog.component';
import { OUT_OF_SCOPE_CODE, readApiError, forbiddenText } from '@core/utils/api-error';
import { secondSignatureText } from '@core/utils/second-signature';
import { DimensionesCompraService } from '../dimensiones-compra.service';

@Component({
  selector: 'app-orden-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService, EquivalenciaCacheService],
  imports: [OrdenEmisionComponent, OrdenAnticiposComponent, OrdenRevisionesComponent, OrdenExcepcionesComponent, ConformidadesListaComponent, ConformidadRegistrarDialogComponent, OrdenEvaluacionComponent, TagModule, OrdenCancelarDialogComponent, OrdenHistorialComponent, OrdenRecepcionesComponent, UsuarioNombreComponent, OrdenCerrarDialogComponent, OrdenDestinoComponent, OrdenRepartoComponent, OrdenFirmasComponent, OrdenRechazarDialogComponent, TerceroLabelComponent,
    ButtonModule, ConfirmDialogModule, MessageModule,
    ProgressSpinnerModule, TableModule, ToastModule, CurrencyPipe, DatePipe, IsoDatePipe, OrdenEstadoTagComponent,
    ProductoLabelComponent, RecepcionFormDialogComponent, RequiereDeshabilitarDirective, RequiereDirective, RouterLink,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>
          {{ ui.TITLE }}@if (order()) { {{ order()!.numero }} <app-orden-estado-tag [estado]="order()!.estado" /> }
        </h1>
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
    </div>

    <section class="surface-panel">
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

          @for (warning of priceWarnings(); track warning.id) {
            <div role="status"><p-message severity="warn"><app-producto-label [id]="warning.id" />: {{ warning.text }}</p-message></div>
          }
          @if (pendingReceipts()) {
            <div class="notice" role="status">
              <p-message severity="warn" [text]="ui.PENDING_RECEIPTS(pendingReceipts())" />
              @if (session.can('compras.orden.editar')) {
                <p-button [label]="ui.CHECK_RECEIPTS" icon="pi pi-refresh" severity="secondary" [loading]="checking()"
                  (onClick)="checkReceipts()" />
              }
            </div>
          }

          @if (evaluationError()) { <p-message severity="warn" [text]="policyUi.EVALUATION.ERROR" role="status" /> }
          @if (findingsFor(null).length) { <app-orden-evaluacion [findings]="findingsFor(null)" /> }
          @if (o.estado === 'BORRADOR' || o.estado === 'PENDIENTE_APROBACION') {
            <app-orden-excepciones [orderId]="orderId" [needed]="missingOffers()" (changed)="onExceptionChanged()" />
          }

          <div class="actions" role="group" [attr.aria-label]="common.ACTIONS">
            @if (canEdit()) {
              <p-button [label]="ui.EDIT" icon="pi pi-pencil" severity="secondary" (onClick)="edit()" />
            }
            @if (canSend()) {
              <p-button [label]="approval.SEND" icon="pi pi-send" [severity]="order()!.requiereEnvio ? undefined : 'secondary'"
                [loading]="acting()" (onClick)="confirmSend()" [disabled]="policyBlocked()" />
            }
            @if (canApprove()) {
              <p-button [label]="ui.APPROVE" icon="pi pi-check" [loading]="acting()" (onClick)="confirmApprove()"
                appRequiereDeshabilitar="compras.orden.aprobar" [requiereBloqueo]="approvalBlock()" />
            }
            @if (canReject()) {
              <p-button [label]="approval.REJECT" icon="pi pi-undo" severity="danger" [outlined]="true" (onClick)="rejectVisible.set(true)"
                appRequiereDeshabilitar="compras.orden.aprobar" [requiereBloqueo]="ownApprovalBlock()" />
            }
            @if (canInvoice()) {
              <p-button [label]="invoiceLabel" icon="pi pi-receipt" severity="secondary"
                [outlined]="true" (onClick)="invoice()" />
            }
            @if (canReturn()) {
              <p-button [label]="returnLabel" icon="pi pi-replay" severity="secondary" [outlined]="true" (onClick)="returnGoods()" />
            }
            @if (canReceive()) {
              <p-button [label]="receipt.RECEIVE_IN_WAREHOUSE" icon="pi pi-download" [ariaLabel]="receipt.RECEIVE_ARIA"
                (onClick)="receiptVisible.set(true)" />
            }
            @if (canConform()) {
              <p-button [label]="conformity.REGISTER" icon="pi pi-verified" (onClick)="conformVisible.set(true)" />
            }
            @if (canClose()) {
              <p-button [label]="ui.CLOSE_ORDER" icon="pi pi-lock" severity="secondary" (onClick)="closeVisible.set(true)"
                appRequiereDeshabilitar="compras.orden.cerrar" [requiereBloqueo]="closeBlock()" />
            }
            @if (canCancel()) {
              <p-button [label]="ui.CANCEL_ORDER" icon="pi pi-times" severity="danger" [outlined]="true"
                (onClick)="cancelVisible.set(true)" appRequiereDeshabilitar="compras.orden.cancelar" />
            }
          </div>
          @if (policyBlocked() && (canSend() || canApprove())) { <small class="field-error" role="status">{{ policyUi.EVALUATION.BLOCKED }}</small> }
          @if (signatureBlock(); as reason) { <p-message severity="info" [text]="ui.CANNOT_APPROVE(reason)" role="status" /> }
          @if (receivable() && !session.can('inventario.recepcion.crear')) { <small class="muted">{{ receipt.NEEDS_INVENTORY }}</small> }
          @if (cancelBlocked()) { <small class="muted">{{ ui.CANCEL_BLOCKED }}</small> }

          <dl class="summary">
            <div><dt>{{ ui.SUPPLIER }}</dt><dd><app-tercero-label [id]="o.proveedorId" />
              @if (findingsFor('proveedorId').length) { <app-orden-evaluacion [findings]="findingsFor('proveedorId')" /> }
            </dd></div>
            <div><dt>{{ common.BRANCH }}</dt><dd>{{ o.sucursal?.nombre ?? common.UNKNOWN_BRANCH }}</dd></div>
            <div><dt>{{ ui.WAREHOUSE }}</dt><dd><app-orden-destino [id]="o.bodegaDestinoId" [warehouse]="o.bodegaDestino" />
              @if (findingsFor('bodegaDestinoId').length) { <app-orden-evaluacion [findings]="findingsFor('bodegaDestinoId')" /> }
            </dd></div>
            <div><dt>{{ ui.ISSUE_DATE }}</dt><dd>{{ o.fechaEmision | isoDate }}</dd></div>
            <div><dt>{{ ui.EXPECTED_DATE }}</dt><dd>{{ o.fechaEntregaEsperada | isoDate }}</dd></div>
            <div><dt>{{ ui.TOTAL }}</dt><dd><strong>{{ o.total | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
            @if (o.iva) {
              <div><dt>{{ splitUi.VAT }}</dt><dd>{{ o.iva | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div><dt>{{ splitUi.TOTAL_WITH_VAT }}</dt><dd><strong>{{ o.totalConIva | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
            }
            <div><dt>{{ ui.PENDING_TOTAL }}</dt><dd><strong>{{ pending() }}</strong></dd></div>
            @if (o.estado === 'CERRADA') {
              <div><dt>{{ ui.CLOSED_ON }}</dt><dd>{{ o.cerradaEn | date: 'dd/MM/yyyy HH:mm' }}</dd></div>
              <div class="wide"><dt>{{ ui.CLOSE_REASON }}</dt><dd>{{ o.motivoCierre || common.NO_VALUE }}</dd></div>
            }
            @if (o.estado === 'CANCELADA') {
              <div><dt>{{ ui.CANCELLED_ON }}</dt><dd>{{ (o.canceladaEn | date: 'dd/MM/yyyy HH:mm') ?? common.NO_VALUE }}</dd></div>
              <div><dt>{{ ui.CANCELLED_BY }}</dt><dd><app-usuario-nombre [id]="o.canceladaPor" /></dd></div>
              <div class="wide"><dt>{{ ui.CANCELLATION_REASON }}</dt><dd>{{ o.motivoCancelacion || common.NO_VALUE }}</dd></div>
            }
            @if (o.cotizacion) {
              <div class="wide"><dt>{{ quoteLabel }}</dt><dd>
                <a class="origin" *appRequiere="'compras.cotizacion.consultar'" [routerLink]="['/compras/cotizaciones', o.cotizacion.id]">{{ o.cotizacion.numero }}</a>
              </dd></div>
            }
            @if (o.solicitudes?.length) {
              <div class="wide"><dt>{{ originLabel }}</dt><dd>
                @for (s of o.solicitudes; track s.id) {
                  <a class="origin" *appRequiere="'compras.solicitud.consultar'" [routerLink]="['/compras/solicitudes', s.id]">{{ s.numero }}</a>
                }
              </dd></div>
            }
            <div class="wide"><dt>{{ ui.NOTES }}</dt><dd>{{ o.observaciones || common.NO_VALUE }}</dd></div>
          </dl>

          @if (o.aprobaciones?.length) {
            <section aria-labelledby="oc-det-firmas">
              <h2 id="oc-det-firmas">{{ approval.SECTION }}</h2>
              <app-orden-firmas [firmas]="o.aprobaciones!" />
            </section>
          }

          <section aria-labelledby="oc-det-lines">
            <h2 id="oc-det-lines">{{ ui.LINES }}</h2>
            @if (findingsFor('lineas').length) { <app-orden-evaluacion [findings]="findingsFor('lineas')" /> }
            @if (hasServices()) { <p-message class="services" severity="info" [text]="servicesHelp()" role="status" /> }
            <p-table [value]="lines()" styleClass="p-datatable-sm" [scrollable]="true">
              <ng-template #header>
                <tr>
                  <th>{{ ui.COLUMNS.PRODUCT }}</th>
                  <th class="num">{{ ui.COLUMNS.ORDERED }}</th>
                  <th class="num">{{ ui.COLUMNS.RECEIVED }}</th>
                  <th class="num">{{ ui.COLUMNS.BALANCE }}</th>
                  <th class="num">{{ ui.COLUMNS.PRICE }}</th>
                  <th class="num">{{ ui.COLUMNS.SUBTOTAL }}</th>
                </tr>
              </ng-template>
              <ng-template #body let-line>
                <tr>
                  <td>
                    @if (line.productoId != null) { <app-producto-label [id]="line.productoId" /> }
                    @else { <span>{{ line.descripcion || lineUi.NO_DESCRIPTION }}</span> }
                    <div class="line-tags">
                      @if (line.typeName) { <p-tag severity="secondary" [value]="line.typeName" /> }
                      @if (line.pendienteRegularizacion) { <p-tag severity="warn" [value]="lineUi.PENDING_REGULARIZATION" /> }
                    </div>
                    @if (line.categoriaActivo) { <small class="muted base">{{ lineUi.CATEGORY }}: {{ categoryName(line.categoriaActivo) }}</small> }
                    @if (line.cuentaContable) { <small class="muted base">{{ lineUi.ACCOUNT }}: {{ accountName(line.cuentaContable) }}</small> }
                    @if (line.centroCostoId) { <small class="muted base">{{ centerName(line.centroCostoId) }}</small> }
                    @if (line.pendienteRegularizacion) { <small class="muted base">{{ lineUi.PENDING_REGULARIZATION_HELP }}</small> }
                  </td>
                  <td class="num">{{ line.ordered }}
                    @if (line.orderedBase) { <small class="muted base">{{ line.orderedBase }}</small> }
                  </td>
                  <td class="num">
                    {{ line.received }}
                    @if (line.receivedBase) { <small class="muted base">{{ line.receivedBase }}</small> }
                  </td>
                  <td class="num"><strong>{{ line.balance }}</strong>
                    @if (line.balanceBase) { <small class="muted base">{{ line.balanceBase }}</small> }
                  </td>
                  <td class="num">{{ line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}
                    @if (line.factor && line.factor !== 1) {
                      <small class="muted base">{{ ui.COLUMNS.PRICE_PER_BASE((line.precioBase | currency: 'USD' : 'symbol' : '1.2-6') ?? '', line.baseName) }}</small>
                    }
                  </td>
                  <td class="num">{{ line.cantidad * line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                </tr>
              </ng-template>
              <ng-template #emptymessage>
                <tr><td colspan="6" class="empty-msg">{{ ui.LINES_EMPTY }}</td></tr>
              </ng-template>
            </p-table>
          </section>

          @if (split(); as calculo) {
            <section aria-labelledby="oc-det-split">
              <h2 id="oc-det-split">{{ splitUi.TITLE }}</h2>
              <ul class="charge-list">
                @for (charge of o.cargos; track $index) {
                  <li>{{ chargeText(charge) }} · <strong>{{ charge.monto | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></li>
                }
              </ul>
              <app-orden-reparto [calculo]="calculo" />
            </section>
          }

          @if (showConformities()) {
            <section aria-labelledby="oc-det-conf">
              <h2 id="oc-det-conf">{{ conformity.TITLE }}</h2>
              <app-conformidades-lista [ordenId]="orderId" [version]="conformitiesVersion()" (resolved)="onConformityResolved()" />
            </section>
          }

          @if (o.estado !== 'BORRADOR' && o.estado !== 'PENDIENTE_APROBACION' && hasGoods()) {
            <app-orden-recepciones [order]="o" />
          }

          <app-orden-revisiones [order]="o" (changed)="onRevisionChanged($event)" />

          @if (o.estado !== 'BORRADOR' && o.estado !== 'PENDIENTE_APROBACION' && session.can('compras.factura.consultar')) {
            <app-orden-anticipos [orderId]="orderId" />
          }

          @if (o.estado !== 'BORRADOR' && o.estado !== 'PENDIENTE_APROBACION') {
            <app-orden-emision [order]="o" />
          }

          <app-orden-historial [order]="o" />
        </div>

        @if (cancelVisible()) {
          <app-orden-cancelar-dialog [order]="o" [(visible)]="cancelVisible" (cancelled)="onCancelled($event)"
            (rejected)="onActionFailed($event)" />
        }

        @if (conformVisible()) {
          <app-conformidad-registrar-dialog [order]="o" [(visible)]="conformVisible" (registered)="onConformityRegistered()" />
        }

        @if (closeVisible()) {
          <app-orden-cerrar-dialog [order]="o" [(visible)]="closeVisible" (closed)="onClosed($event)" />
        }

        @if (rejectVisible()) {
          <app-orden-rechazar-dialog [order]="o" [(visible)]="rejectVisible" (rejected)="onRejected($event)" />
        }

        @if (receiptVisible()) {
          <app-recepcion-form-dialog [(visible)]="receiptVisible" [orderId]="orderId" (created)="onReceived($event)" />
        }
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.25rem; }
    .actions, .notice { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; margin: 0; }
    .summary dt { font-size: 0.875rem; color: var(--p-text-muted-color); }
    .summary dd { margin: 0.2rem 0 0; }
    .summary .wide { grid-column: 1 / -1; }
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .num { text-align: right; white-space: nowrap; }
    .base { display: block; }
    .charge-list { margin: 0 0 0.75rem; padding-left: 1.25rem; }
    .origin { margin-right: 0.75rem; }
    .services { display: block; margin-bottom: 0.75rem; }
    .line-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class OrdenDetailPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ordenes = inject(OrdenCompraService);
  private readonly prices = inject(CotizacionService);
  private readonly deviations = signal<DesviacionPrecio[]>([]);
  readonly priceWarnings = computed(() => this.deviations().filter(d => d.excede).map(d => ({
    id: d.productoId,
    text: PRECIO_UI.WARNING(d.desviacion, formatCurrency(d.ultimoBase, 'en-US', '$', 'USD', '1.2-6'),
      d.fecha.split('-').reverse().join('/'), d.documentoNumero),
  })));
  readonly quoteLabel = COTIZACION_UI.ORIGIN;
  private readonly productCache = inject(ProductoCacheService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);
  readonly session = inject(SessionService);
  readonly units = inject(EquivalenciaCacheService);

  readonly ui = COMPRAS_UI.DETAIL;
  readonly receipt = COMPRAS_UI.RECEIPT;
  readonly common = COMPRAS_UI.COMMON;
  readonly originLabel = SOLICITUD_UI.ORIGIN;
  readonly lineUi = LINEA_UI;
  readonly servicesHelp = secondSignatureText(this.lineUi.SERVICES_HELP, this.lineUi.SERVICES_HELP_EXEMPT);
  readonly policyUi = POLITICA_UI;
  readonly conformity = CONFORMIDAD_UI;
  readonly conformVisible = signal(false);
  readonly conformitiesVersion = signal(0);
  // Resolved only when a line has a cost center to name.
  private readonly injector = inject(Injector);
  private readonly findings = signal<HallazgoPolitica[]>([]);
  readonly evaluationError = signal(false);
  readonly policyBlocked = computed(() => this.findings().some(f => f.severidad === 'BLOQUEO'));
  private readonly centers = signal<ReadonlyMap<number, string>>(new Map());
  private readonly accounts = signal<ReadonlyMap<string, string>>(new Map());
  private readonly categories = signal<ReadonlyMap<string, string>>(new Map());
  readonly splitUi = COMPRAS_UI.SPLIT;
  readonly approval = COMPRAS_UI.APPROVAL;
  readonly invoiceLabel = FACTURA_UI.NEW;
  readonly returnLabel = DEVOLUCION_UI.RETURN;

  readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly order = signal<OrdenCompra | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly acting = signal(false);
  readonly actionError = signal<string | null>(null);

  readonly receiptVisible = signal(false);
  readonly closeVisible = signal(false);
  readonly cancelVisible = signal(false);
  readonly rejectVisible = signal(false);
  readonly pendingReceipts = signal(0);
  readonly checking = signal(false);

  readonly lines = computed(() => (this.order()?.lineas ?? []).map(line => {
    const baseName = line.productoId === null ? null : this.units.baseName(line.productoId);
    // Lines older than the units bring no name: they were captured in the base unit of the product.
    const unit = line.unidadNombre ?? baseName;
    const equivalence = (cantidadBase: number | undefined) =>
      baseEquivalence({ cantidad: line.cantidad, factor: line.factor, cantidadBase }, baseName);
    return {
      ...line,
      service: isService(line),
      typeName: line.tipoLinea && line.tipoLinea !== 'BIEN' ? LINEA_UI.TYPES[line.tipoLinea] : null,
      baseName: baseName ?? CATALOGO_UI.UNIT_PICKER.BASE_FALLBACK,
      ordered: quantityText(line.cantidad, unit),
      orderedBase: equivalence(line.cantidadBase),
      received: quantityText(line.cantidadRecibida, unit),
      receivedBase: equivalence(line.recibidaBase),
      balance: quantityText(line.saldo, unit),
      balanceBase: equivalence(line.saldoBase),
    };
  }));
  /** Only an order with something besides quantity by price has a split worth showing. */
  readonly split = computed<CalculoOrden | null>(() => {
    const o = this.order();
    const relevant = o && (o.cargos?.length || o.iva || o.lineas.some(l => l.descuento));
    return relevant ? o as CalculoOrden : null;
  });

  chargeText(charge: CargoOrden): string {
    const ui = COMPRAS_UI.CHARGES;
    return [ui.TYPES[charge.tipo], charge.descripcion, `${ui.BASIS.toLowerCase()} ${ui.BASES[charge.base].toLowerCase()}`,
      charge.delProveedor ? null : ui.THIRD_PARTY_HINT].filter(Boolean).join(' · ');
  }

  private readonly pendingSummary = computed(() => summarizePending(this.order()?.lineas ?? []));
  readonly pending = computed(() => {
    const summary = this.pendingSummary();
    return pendingText(summary, summary.productoId === null ? null : this.units.baseName(summary.productoId));
  });
  // Services are fulfilled by conformities: only goods go back to a supplier or wait for a warehouse.
  readonly hasReceipts = computed(() => (this.order()?.lineas ?? []).some(line => line.cantidadRecibida > 0));
  readonly hasGoods = computed(() => (this.order()?.lineas ?? []).some(line => !isService(line)));
  readonly hasGoodsReceived = computed(() =>
    (this.order()?.lineas ?? []).some(line => !isService(line) && line.cantidadRecibida > 0));
  readonly showConformities = computed(() => this.hasServices() && this.session.can('compras.conformidad.consultar')
    && !['BORRADOR', 'PENDIENTE_APROBACION'].includes(this.order()!.estado));
  readonly canConform = computed(() => ['APROBADA', 'PARCIAL'].includes(this.order()?.estado ?? '')
    && (this.order()?.lineas ?? []).some(line => isService(line) && line.saldo > 0)
    && this.session.can('compras.conformidad.registrar'));
  readonly canEdit = computed(() => this.order()?.estado === 'BORRADOR' && this.session.can('compras.orden.editar'));
  readonly canInvoice = computed(() => ['APROBADA', 'PARCIAL', 'RECIBIDA', 'CERRADA'].includes(this.order()?.estado ?? '')
    && this.session.can('compras.factura.registrar'));
  readonly canReturn = computed(() => this.hasGoodsReceived() && this.session.can('compras.devolucion.crear'));
  readonly canSend = computed(() => this.order()?.estado === 'BORRADOR' && this.session.can('compras.orden.crear'));
  // With several signatures a draft has to be sent first.
  readonly canApprove = computed(() => {
    const order = this.order();
    return order?.estado === 'PENDIENTE_APROBACION' || (order?.estado === 'BORRADOR' && !order.requiereEnvio);
  });
  readonly hasServices = computed(() => (this.order()?.lineas ?? []).some(isService));
  readonly approvalBlock = computed(() => this.ownApprovalBlock()
    ?? (this.policyBlocked() ? this.policyUi.EVALUATION.BLOCKED : null));
  readonly canReject = computed(() => this.order()?.estado === 'PENDIENTE_APROBACION');
  readonly ownApprovalBlock = computed(() => {
    const order = this.order();
    const userId = this.session.userId();
    // The server knows the levels; older responses only allow to tell authorship.
    if (order?.impedimentoFirma !== undefined) return order.impedimentoFirma;
    return order && userId !== null && !this.session.sinSegundaFirma() && (order.creadoPor === userId || order.modificadoPor === userId)
      ? this.ui.OWN_APPROVAL : null;
  });
  // The tooltip of the disabled buttons is easy to miss; the reason is also written out.
  readonly signatureBlock = computed(() => (this.canApprove() || this.canReject())
    && this.session.can('compras.orden.aprobar') ? this.ownApprovalBlock() : null);
  readonly receivable = computed(() => {
    const state = this.order()?.estado;
    return (state === 'APROBADA' || state === 'PARCIAL')
      && (this.order()?.lineas ?? []).some(line => line.saldo > 0 && isReceivable(line));
  });
  readonly canReceive = computed(() => this.receivable() && this.session.can('inventario.recepcion.crear'));
  readonly canCancel = computed(() => {
    const state = this.order()?.estado;
    return (state === 'BORRADOR' || state === 'PENDIENTE_APROBACION' || state === 'APROBADA') && !this.hasReceipts();
  });
  readonly canClose = computed(() => {
    const state = this.order()?.estado;
    return state === 'APROBADA' || state === 'PARCIAL';
  });
  readonly closeBlock = computed(() => this.pendingReceipts() ? this.ui.CLOSE_BLOCKED : null);
  readonly cancelBlocked = computed(() => {
    const state = this.order()?.estado;
    return (state === 'PARCIAL' || (state === 'APROBADA' && this.hasReceipts()));
  });

  constructor() {
    const notice = (this.router.getCurrentNavigation()?.extras.state ?? history.state)?.['notice'];
    this.load(typeof notice === 'string' ? notice : undefined);
  }

  returnGoods(): void {
    void this.router.navigate(['/compras/devoluciones/nueva'], { queryParams: { ordenId: this.orderId } });
  }

  back(): void { void this.router.navigate(['/compras/ordenes']); }
  edit(): void { void this.router.navigate(['/compras/ordenes', this.orderId, 'editar']); }

  onRevisionChanged(message: { severity: 'success' | 'error'; summary: string }): void {
    this.toast.add({ ...message, life: 8000 });
    this.load();
  }

  load(notice?: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ordenes.obtener(this.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.order.set(order);
        this.loading.set(false);
        this.resolveNames(order);
        this.evaluate(order);
        this.loadClassifications(order);
        this.loadPendingReceipts(order);
        this.loadDeviations(order.id);
        if (notice) { this.toast.add({ severity: 'success', summary: notice }); }
      },
      error: (err: UiError) => {
        // The shell already says it is not available; the list is the only place to go.
        if (readApiError(err).codigo === OUT_OF_SCOPE_CODE) {
          void this.router.navigate(['/compras/ordenes'], { replaceUrl: true });
          return;
        }
        this.loadError.set(this.loadMessage(err));
        this.loading.set(false);
      },
    });
  }

  confirmApprove(): void {
    // The version of the order the person is reading, not the one at the time of accepting.
    const { numero, version } = this.order()!;
    this.confirm.confirm({
      header: numero,
      message: this.withWarnings(this.ui.CONFIRM_APPROVE),
      icon: 'pi pi-question-circle',
      acceptLabel: this.ui.APPROVE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.run(this.ordenes.aprobar(this.orderId, version), this.ui.APPROVED),
    });
  }

  invoice(): void {
    void this.router.navigate(['/compras', 'facturas', 'nueva'], { queryParams: { ordenId: this.orderId } });
  }

  confirmSend(): void {
    const { numero, version } = this.order()!;
    this.confirm.confirm({
      header: numero,
      message: this.withWarnings(this.approval.CONFIRM_SEND),
      icon: 'pi pi-question-circle',
      acceptLabel: this.approval.SEND,
      rejectLabel: this.common.CANCEL,
      accept: () => this.run(this.ordenes.enviar(this.orderId, version), this.approval.SENT),
    });
  }

  // Findings the screen has no field for go above the actions (`null`).
  missingOffers(): boolean {
    return this.findings().some(f => f.codigo === 'COM-POL-031');
  }

  onExceptionChanged(): void {
    this.refresh();
  }

  findingsFor(field: 'proveedorId' | 'bodegaDestinoId' | 'lineas' | null): HallazgoPolitica[] {
    return this.findings().filter(f => {
      const own = f.campo === 'proveedorId' || f.campo === 'bodegaDestinoId' || f.campo === 'lineas' ? f.campo : null;
      return own === field;
    });
  }

  centerName(id: number): string {
    return this.centers().get(id) ?? this.lineUi.CENTER_UNKNOWN;
  }

  // Without permission to read those lists the code alone still identifies them.
  accountName(code: string): string {
    return this.accounts().get(code) ?? code;
  }

  categoryName(code: string): string {
    return this.categories().get(code) ?? code;
  }

  private withWarnings(question: string): string {
    const warnings = this.findings().filter(f => f.severidad === 'AVISO').map(f => f.mensaje);
    return warnings.length ? `${question} ${this.policyUi.EVALUATION.WARNINGS(warnings.join(' '))}` : question;
  }

  private evaluate(order: OrdenCompra): void {
    if (order.estado !== 'BORRADOR' && order.estado !== 'PENDIENTE_APROBACION') {
      this.findings.set([]);
      this.evaluationError.set(false);
      return;
    }
    this.ordenes.evaluacion(order.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.findings.set(result.hallazgos);
        this.evaluationError.set(false);
      },
      error: () => {
        this.findings.set([]);
        this.evaluationError.set(true);
      },
    });
  }

  private loadClassifications(order: OrdenCompra): void {
    const accounting = this.session.can('contabilidad.plan.consultar');
    const dimensionApi = this.injector.get(DimensionesCompraService);
    if (dimensionApi.allowed() && order.lineas.some(l => l.centroCostoId != null)) {
      dimensionApi.nombres('CENTRO_COSTO').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.centers.set(new Map(list.map(c => [c.id, `${c.codigo} · ${c.nombre}`]))),
        error: () => this.centers.set(new Map()),
      });
    }
    if (accounting && order.lineas.some(l => !!l.cuentaContable)) {
      this.injector.get(ContabilidadService).cuentas().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.accounts.set(new Map(list.map(c => [c.codigo, `${c.codigo} · ${c.nombre}`]))),
        error: () => this.accounts.set(new Map()),
      });
    }
    if (order.lineas.some(l => !!l.categoriaActivo) && this.session.can('activos.activo.consultar')) {
      this.injector.get(ActivosService).categorias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.categories.set(new Map(list.map(c => [c.codigo, `${c.codigo} · ${c.nombre}`]))),
        error: () => this.categories.set(new Map()),
      });
    }
  }

  onConformityRegistered(): void {
    this.toast.add({ severity: 'success', summary: this.conformity.REGISTERED });
    this.conformitiesVersion.update(v => v + 1);
  }

  onConformityResolved(): void {
    this.refresh();
  }

  onRejected(order: OrdenCompra | null): void {
    this.actionError.set(null);
    if (!order) {
      this.actionError.set(this.ui.ACTION_CONFLICT);
      this.refresh();
      return;
    }
    this.order.set(order);
    this.toast.add({ severity: 'success', summary: this.approval.REJECTED });
  }

  onCancelled(order: OrdenCompra): void {
    this.actionError.set(null);
    this.order.set(order);
    this.toast.add({ severity: 'success', summary: this.ui.CANCELLED });
  }

  onActionFailed(err: UiError): void {
    const { message, reload } = actionFailure(err);
    this.actionError.set(message);
    if (reload) this.refresh();
  }

  onReceived(recepcion: RecepcionResponse): void {
    this.toast.add({ severity: 'success', summary: INVENTARIO_UI.RECEPCIONES.CREATED_NUMBER(recepcion.numeroRecepcion) });
    this.refresh();
  }

  onClosed(order: OrdenCompra | null): void {
    this.actionError.set(null);
    if (!order) {
      this.actionError.set(this.ui.ACTION_CONFLICT);
      this.refresh();
      return;
    }
    this.order.set(order);
    this.toast.add({ severity: 'success', summary: this.ui.CLOSED });
  }

  checkReceipts(): void {
    this.checking.set(true);
    this.actionError.set(null);
    this.ordenes.reintentar(this.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: receipts => {
        this.checking.set(false);
        const voided = receipts.filter(r => r.estado === 'ANULADA').length;
        if (voided) this.toast.add({ severity: 'warn', summary: this.ui.RECEIPTS_VOIDED(voided), sticky: true });
        if (receipts.length > voided) {
          this.toast.add({ severity: 'success', summary: this.ui.RECEIPTS_CONFIRMED(receipts.length - voided) });
        }
        this.refresh();
      },
      error: (err: UiError) => {
        this.checking.set(false);
        this.actionError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : this.ui.CHECK_ERROR);
      },
    });
  }

  private loadPendingReceipts(order: OrdenCompra): void {
    // Only an order that received something can have one.
    if (!(order.lineas ?? []).some(line => !isService(line) && line.cantidadRecibida > 0)) {
      this.pendingReceipts.set(0);
      return;
    }
    this.ordenes.pendientes(this.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: receipts => this.pendingReceipts.set(receipts.length),
      error: () => this.pendingReceipts.set(0),
    });
  }

  private run(action$: Observable<OrdenCompra>, successMessage: string): void {
    this.acting.set(true);
    this.actionError.set(null);
    action$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.acting.set(false);
        this.order.set(order);
        this.evaluate(order);
        const partial = successMessage === this.ui.APPROVED && order.estado === 'PENDIENTE_APROBACION';
        this.toast.add({ severity: 'success', summary: partial ? this.approval.SIGNED : successMessage });
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.onActionFailed(err);
      },
    });
  }

  // Reload silently so a 409 or a new receipt shows the current state without the page spinner.
  private refresh(): void {
    this.ordenes.obtener(this.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.order.set(order);
        this.loadPendingReceipts(order);
        this.evaluate(order);
      },
      error: () => undefined,
    });
  }

  private loadMessage(err: UiError): string {
    if (err.status === 404) { return this.ui.NOT_FOUND; }
    if (err.status === 403) { return forbiddenText(err, this.common.FORBIDDEN_HINT); }
    return err.userMessage ?? this.ui.LOAD_ERROR;
  }

  private loadDeviations(orderId: number): void {
    if (!this.session.can('compras.precio.consultar')) return;
    this.prices.desviaciones(orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.deviations.set(list),
      error: () => this.deviations.set([]),
    });
  }

  private resolveNames(order: OrdenCompra): void {
    this.productCache.ensure(order.lineas.flatMap(l => l.productoId ?? []));
    const { productoId } = summarizePending(order.lineas);
    const captured = order.lineas.filter(l => !l.unidadNombre || (l.factor != null && l.factor !== 1))
      .flatMap(l => l.productoId ?? []);
    this.units.ensure(productoId === null ? captured : [...captured, productoId]);
  }
}
