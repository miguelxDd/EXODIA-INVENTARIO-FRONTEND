import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { Observable } from 'rxjs';
import { COMPRAS_UI, COTIZACION_UI, ORDEN_ESTADO_LABELS } from '@core/constants';
import { Cotizacion, CotizacionPrecio } from '@core/models';
import { CotizacionService, ScopeOptionsService } from '@core/services';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UiError, fromIsoDate, serverDetail, toIsoDate } from '../ordenes/orden-utils';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';
import { readApiError } from '@core/utils/api-error';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { CotizacionAdjuntosComponent } from './cotizacion-adjuntos.component';
import { CotizacionInvitarDialogComponent } from './cotizacion-invitar-dialog.component';
import { CotizacionVersionesDialogComponent } from './cotizacion-versiones-dialog.component';

interface Answer {
  supplier: number | null;
  reference: string;
  date: Date | null;
  until: Date | null;
  delivery: number | null;
  credit: number | null;
  conditions: string;
  vat: boolean;
  freight: number | null;
  charges: number | null;
  discount: number | null;
  warranty: string;
  lateReason: string;
  prices: Partial<Record<number, number>>;
}

@Component({
  selector: 'app-cotizacion-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, FormsModule, RouterLink, ButtonModule, CheckboxModule, DatePickerModule, FechaInicialDirective,
    InputNumberModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule, TagModule,
    ProductoLabelComponent, TerceroLabelComponent, TerceroPickerComponent, RequiereDirective, IsoDatePipe, MotivoDialogComponent,
    CotizacionAdjuntosComponent, CotizacionInvitarDialogComponent, CotizacionVersionesDialogComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ quote()?.numero }}</h1><p>{{ quote()?.motivo }}</p></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/cotizaciones" />
    </div>

    <section class="surface-panel">
      @if (notice()) { <div role="status"><p-message severity="success" [text]="notice()!" /></div> }
      @if (error()) { <div role="alert"><p-message severity="error" [text]="error()!" /></div> }

      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (quote(); as q) {
        <div class="stack">
          <div class="actions">
            <p-tag [value]="ui.STATES[q.estado]" [severity]="ui.SEVERITY[q.estado]" />
            <span>{{ q.sucursalNombre ?? common.UNKNOWN_BRANCH }}</span>
            @for (request of q.solicitudes?.length ? q.solicitudes! : (q.solicitud ? [q.solicitud] : []); track request.id) {
              <a *appRequiere="'compras.solicitud.consultar'" [routerLink]="['/compras/solicitudes', request.id]">{{ request.numero }}</a>
            }
            @if (q.fechaCierre) { <span>{{ ui.CLOSING_DATE }}: {{ q.fechaCierre | isoDate }}</span> }
            @if (q.estado === 'ABIERTA') {
              <ng-container *appRequiere="'compras.cotizacion.gestionar'">
                <p-button [label]="ui.ANSWER" icon="pi pi-pencil" severity="secondary" [outlined]="true" (onClick)="edit(null)" />
                <p-button [label]="ui.INVITE" icon="pi pi-user-plus" severity="secondary" [outlined]="true" (onClick)="inviting.set(true)" />
                <p-button [label]="ui.DISCARD" icon="pi pi-ban" severity="secondary" [text]="true" (onClick)="discard(q)" />
              </ng-container>
              <p-button *appRequiere="'compras.cotizacion.adjudicar'" [label]="ui.VOID" icon="pi pi-times-circle" severity="secondary"
                [text]="true" (onClick)="voiding.set(true)" />
            }
          </div>
          @if (q.causaDesierta) { <p class="cause">{{ ui.VOID_CAUSE }}: {{ q.causaDesierta }}</p> }

          @if (answer(); as a) {
            <form class="stack panel" (ngSubmit)="saveAnswer(q)" aria-labelledby="co-respuesta">
              <h2 id="co-respuesta">{{ ui.ANSWER_OF }}</h2>
              <div class="grid">
                <div class="field"><label for="co-proveedor">{{ ui.FIELDS.SUPPLIERS }}</label>
                  <app-tercero-picker inputId="co-proveedor" partyRole="PROVEEDOR" name="proveedor" [(ngModel)]="a.supplier" />
                </div>
                <label class="field">{{ ui.FIELDS.REFERENCE }}<input pInputText name="referencia" maxlength="60" [(ngModel)]="a.reference" /></label>
                <label class="field">{{ ui.FIELDS.OFFER_DATE }}
                  <p-datepicker appFechaInicial name="fecha" dateFormat="dd/mm/yy" [(ngModel)]="a.date" appendTo="body" />
                </label>
                <label class="field">{{ ui.FIELDS.VALID_UNTIL }}
                  <p-datepicker appFechaInicial name="vigencia" dateFormat="dd/mm/yy" [(ngModel)]="a.until" [showClear]="true" appendTo="body" />
                </label>
                <label class="field">{{ ui.FIELDS.DELIVERY_DAYS }}<p-inputNumber name="plazo" [min]="0" [(ngModel)]="a.delivery" [inputStyle]="{ width: '100%' }" /></label>
                <label class="field">{{ ui.FIELDS.CREDIT_DAYS }}<p-inputNumber name="credito" [min]="0" [(ngModel)]="a.credit" [inputStyle]="{ width: '100%' }" /></label>
                <label class="field">{{ ui.FIELDS.FREIGHT }}
                  <p-inputNumber name="flete" [min]="0" mode="currency" currency="USD" locale="en-US" [(ngModel)]="a.freight" [inputStyle]="{ width: '100%' }" />
                </label>
                <label class="field">{{ ui.OTHER_CHARGES }}
                  <p-inputNumber name="otros" [min]="0" mode="currency" currency="USD" locale="en-US" [(ngModel)]="a.charges" [inputStyle]="{ width: '100%' }" />
                </label>
                <label class="field">{{ ui.DISCOUNT }}
                  <p-inputNumber name="descuento" [min]="0" mode="currency" currency="USD" locale="en-US" [(ngModel)]="a.discount" [inputStyle]="{ width: '100%' }" />
                  @if (answerErrors()['descuento']; as message) { <small class="field-error" role="alert">{{ message }}</small> }
                </label>
                <label class="field">{{ ui.WARRANTY }}<input pInputText name="garantia" maxlength="300" [(ngModel)]="a.warranty" /></label>
                @if (closed(q)) {
                  <label class="field">{{ ui.LATE_REASON }}
                    <input pInputText name="tardanza" maxlength="300" [(ngModel)]="a.lateReason" />
                    @if (answerErrors()['motivoTardanza']; as message) { <small class="field-error" role="alert">{{ message }}</small> }
                  </label>
                }
                <label class="field">{{ ui.FIELDS.CONDITIONS }}<input pInputText name="condiciones" maxlength="300" [(ngModel)]="a.conditions" /></label>
              </div>
              <label class="check"><p-checkbox name="iva" [binary]="true" [(ngModel)]="a.vat" /> {{ ui.FIELDS.VAT_INCLUDED }}</label>
              @for (line of q.lineas; track line.id) {
                <div class="line">
                  <span class="name"><app-producto-label [id]="line.productoId" />
                    <small class="muted">{{ line.cantidad | number: '1.0-6' }} {{ line.unidadNombre }}</small></span>
                  <label class="field">{{ ui.FIELDS.PRICE }}
                    <p-inputNumber [name]="'p' + line.id" [min]="0" mode="currency" currency="USD" locale="en-US"
                      [maxFractionDigits]="6" [minFractionDigits]="2" [ngModel]="a.prices[line.id] ?? null"
                      (onInput)="a.prices[line.id] = amount($event.value)" />
                  </label>
                </div>
              }
              <div class="actions">
                <p-button type="submit" [label]="ui.SAVE_ANSWER" icon="pi pi-check" [loading]="acting()" />
                <p-button type="button" [label]="ui.CLOSE" severity="secondary" [text]="true" (onClick)="answer.set(null)" />
              </div>
            </form>
          }

          <section aria-labelledby="co-comparativo">
            <h2 id="co-comparativo">{{ ui.COMPARISON }}</h2>
            <small class="muted">{{ ui.COMPARISON_HINT }}</small>
            <div class="matrix">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{{ ui.FIELDS.PRODUCT }}</th>
                    @for (offer of q.ofertas; track offer.proveedorId) {
                      <th scope="col">
                        <app-tercero-label [id]="offer.proveedorId" />
                        @if (offer.vencida) { <p-tag severity="danger" [value]="ui.EXPIRED" /> }
                        @if (offer.tardia) { <p-tag severity="warn" [value]="ui.LATE" /> }
                        @if (offer.respondida) {
                          <small class="muted block">{{ ui.FIELDS.DELIVERY_DAYS }}: {{ offer.plazoDias ?? common.NO_VALUE }} ·
                            {{ ui.FIELDS.CREDIT_DAYS }}: {{ offer.diasCredito ?? common.NO_VALUE }}</small>
                          @if (offer.condiciones) { <small class="muted block">{{ offer.condiciones }}</small> }
                          @if (offer.garantia) { <small class="muted block">{{ ui.WARRANTY }}: {{ offer.garantia }}</small> }
                          @if (offer.otrosCargos) {
                            <small class="muted block">{{ ui.OTHER_CHARGES }}: {{ offer.otrosCargos | currency: 'USD' : 'symbol' : '1.2-2' }}</small>
                          }
                          @if (offer.descuento) {
                            <small class="muted block">{{ ui.DISCOUNT }}: {{ offer.descuento | currency: 'USD' : 'symbol' : '1.2-2' }}</small>
                          }
                          <p-button [label]="ui.VERSIONS" [link]="true" size="small" (onClick)="versionsOf.set(offer.proveedorId)" />
                          @if (q.estado === 'ABIERTA') {
                            <p-button *appRequiere="'compras.cotizacion.gestionar'" [label]="ui.ANSWER" [link]="true" size="small"
                              (onClick)="edit(offer.proveedorId)" />
                          }
                        } @else {
                          <small class="muted block">{{ ui.NO_ANSWER }}</small>
                        }
                      </th>
                    }
                    @if (q.estado === 'ABIERTA') { <th scope="col">{{ ui.AWARDED }}</th> }
                  </tr>
                </thead>
                <tbody>
                  @for (line of q.lineas; track line.id) {
                    <tr>
                      <th scope="row"><app-producto-label [id]="line.productoId" />
                        <small class="muted block">{{ line.cantidad | number: '1.0-6' }} {{ line.unidadNombre }}</small></th>
                      @for (offer of q.ofertas; track offer.proveedorId) {
                        <td [class.best]="price(offer.precios, line.id)?.mejor">
                          @if (price(offer.precios, line.id); as p) {
                            <strong>{{ p.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}</strong>
                            <small class="block">{{ ui.LANDED((p.costoBase | currency: 'USD' : 'symbol' : '1.2-6') ?? '') }}</small>
                            @if (p.ultimoPagado !== null) {
                              <small class="muted block">{{ ui.LAST_PAID((p.ultimoPagado | currency: 'USD' : 'symbol' : '1.2-6') ?? '') }}</small>
                            }
                            @if (p.mejor) { <p-tag severity="success" [value]="ui.BEST" /> }
                            @if (p.adjudicada) { <p-tag severity="info" [value]="ui.AWARDED" /> }
                          } @else {
                            <small class="muted">{{ ui.NOT_QUOTED }}</small>
                          }
                        </td>
                      }
                      @if (q.estado === 'ABIERTA') {
                        <td class="pick">
                          <p-select [options]="choices()[line.id] ?? []" optionLabel="label" optionValue="value" [showClear]="true"
                            [placeholder]="ui.NONE_AWARD" [ariaLabel]="ui.AWARDED" appendTo="body" [ngModel]="picks[line.id] ?? null"
                            (ngModelChange)="picks[line.id] = $event">
                            <ng-template #selectedItem let-item><app-tercero-label [id]="item.value" /></ng-template>
                            <ng-template #item let-item><app-tercero-label [id]="item.value" /></ng-template>
                          </p-select>
                          @if (needsReason(q, line.id)) {
                            <input pInputText [attr.aria-label]="ui.FIELDS.WHY" [placeholder]="ui.FIELDS.WHY" maxlength="200"
                              [ngModel]="reasons[line.id] ?? ''" (ngModelChange)="reasons[line.id] = $event" />
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>

          @if (q.estado === 'ABIERTA') {
            <form class="grid" *appRequiere="'compras.cotizacion.adjudicar'" (ngSubmit)="award(q)">
              <label class="field">{{ ui.FIELDS.WAREHOUSE }}
                <p-select name="bodega" [options]="warehouses()" optionLabel="label" optionValue="id" [(ngModel)]="warehouse"
                  [filter]="true" filterBy="label" appendTo="body" />
              </label>
              <label class="field">{{ ui.FIELDS.ISSUE_DATE }}
                <p-datepicker appFechaInicial name="emision" dateFormat="dd/mm/yy" [(ngModel)]="issued" appendTo="body" />
              </label>
              <div class="end"><p-button type="submit" [label]="ui.AWARD" icon="pi pi-check-square" [loading]="acting()" /></div>
            </form>
          }

          <app-cotizacion-adjuntos [quote]="q" />

          @if (q.ordenes.length) {
            <section aria-labelledby="co-ordenes">
              <h2 id="co-ordenes">{{ ui.ORDERS }}</h2>
              <ul>
                @for (o of q.ordenes; track o.id) {
                  <li><a [routerLink]="['/compras/ordenes', o.id]">{{ o.numero }}</a> · <app-tercero-label [id]="o.proveedorId" />
                    · {{ orderStates[o.estado] }}</li>
                }
              </ul>
            </section>
          }
        </div>

        @if (voiding()) {
          <app-motivo-dialog [visible]="true" (visibleChange)="voiding.set(false)" [heading]="ui.VOID" [help]="ui.VOID_HELP"
            [confirmLabel]="ui.VOID" [maxLength]="500" [busy]="acting()" (confirmed)="voidQuote(q, $event)" />
        }
        @if (inviting()) {
          <app-cotizacion-invitar-dialog [quote]="q" (closed)="inviting.set(false)" (saved)="onInvited($event)" />
        }
        @if (versionsOf(); as supplier) {
          <app-cotizacion-versiones-dialog [quoteId]="q.id" [supplierId]="supplier" (closed)="versionsOf.set(null)" />
        }
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .panel { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 1rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
    .check { display: inline-flex; align-items: center; gap: 0.5rem; }
    .line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
    .name { flex: 1 1 14rem; }
    .name small { margin-left: 0.35rem; }
    .end { align-self: end; }
    .matrix { overflow-x: auto; margin-top: 0.5rem; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid var(--p-content-border-color); padding: 0.5rem; text-align: left; vertical-align: top; }
    td.best { background: var(--p-content-hover-background); }
    .pick { min-width: 14rem; }
    .pick input { display: block; width: 100%; margin-top: 0.35rem; }
    h2 { font-size: 1.1rem; margin: 0 0 0.35rem; }
    .muted { color: var(--p-text-muted-color); }
    .block { display: block; }
    .cause { margin: 0; overflow-wrap: anywhere; }
  `,
})
export class CotizacionDetailPageComponent {
  private readonly api = inject(CotizacionService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = COTIZACION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly orderStates = ORDEN_ESTADO_LABELS;
  readonly quote = signal<Cotizacion | null>(null);
  readonly warehouses = signal<{ id: number; label: string }[]>([]);
  readonly answer = signal<Answer | null>(null);
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly voiding = signal(false);
  readonly inviting = signal(false);
  readonly versionsOf = signal<number | null>(null);
  readonly answerErrors = signal<Partial<Record<string, string>>>({});
  readonly choices = computed(() => {
    const quote = this.quote();
    return Object.fromEntries((quote?.lineas ?? []).map(line => [line.id, quote!.ofertas
      .filter(o => !o.vencida && o.precios.some(p => p.lineaId === line.id))
      .map(o => ({ value: o.proveedorId, label: String(o.proveedorId) }))])) as
      Partial<Record<number, { value: number; label: string }[]>>;
  });

  warehouse: number | null = null;
  issued: Date | null = businessNow();
  picks: Partial<Record<number, number>> = {};
  reasons: Partial<Record<number, string>> = {};

  constructor() {
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: quote => {
        this.show(quote);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  amount(value: number | string | null | undefined): number { return Number(value ?? 0); }

  price(prices: CotizacionPrecio[], line: number): CotizacionPrecio | undefined {
    return prices.find(p => p.lineaId === line);
  }

  needsReason(quote: Cotizacion, line: number): boolean {
    const supplier = this.picks[line];
    const offer = quote.ofertas.find(o => o.proveedorId === supplier);
    return !!offer && !this.price(offer.precios, line)?.mejor;
  }

  closed(quote: Cotizacion): boolean {
    return !!quote.fechaCierre && toIsoDate(businessNow()) > quote.fechaCierre;
  }

  voidQuote(quote: Cotizacion, cause: string): void {
    this.run(this.api.desierta(quote.id, quote.version, cause), this.ui.VOIDED_NOTICE);
  }

  onInvited(quote: Cotizacion): void {
    this.inviting.set(false);
    this.notice.set(this.ui.INVITED);
    this.show(quote);
  }

  edit(supplier: number | null): void {
    this.answerErrors.set({});
    const offer = this.quote()?.ofertas.find(o => o.proveedorId === supplier);
    this.answer.set({
      supplier,
      reference: offer?.referencia ?? '',
      date: offer?.fecha ? fromIsoDate(offer.fecha) : businessNow(),
      until: offer?.vigencia ? fromIsoDate(offer.vigencia) : null,
      delivery: offer?.plazoDias ?? null,
      credit: offer?.diasCredito ?? null,
      conditions: offer?.condiciones ?? '',
      vat: offer?.preciosIncluyenIva ?? false,
      freight: offer?.flete || null,
      charges: offer?.otrosCargos || null,
      discount: offer?.descuento || null,
      warranty: offer?.garantia ?? '',
      lateReason: '',
      prices: Object.fromEntries((offer?.precios ?? []).map(p => [p.lineaId, p.precioUnitario])),
    });
  }

  saveAnswer(quote: Cotizacion): void {
    const a = this.answer();
    const lineas = quote.lineas.filter(l => a?.prices[l.id] !== undefined)
      .map(l => ({ lineaId: l.id, precioUnitario: a!.prices[l.id]! }));
    if (!a || a.supplier === null || !a.date || !lineas.length) {
      this.error.set(this.ui.ANSWER_REQUIRED);
      return;
    }
    if (this.closed(quote) && !a.lateReason.trim()) {
      this.answerErrors.set({ motivoTardanza: this.ui.LATE_REQUIRED });
      return;
    }
    this.answerErrors.set({});
    this.run(this.api.responder(quote.id, a.supplier, {
      version: quote.version, referencia: a.reference.trim() || null, fecha: toIsoDate(a.date),
      vigencia: a.until ? toIsoDate(a.until) : null, plazoDias: a.delivery, diasCredito: a.credit,
      condiciones: a.conditions.trim() || null, preciosIncluyenIva: a.vat, flete: a.freight, lineas,
      ...(a.charges === null ? {} : { otrosCargos: a.charges }),
      ...(a.discount === null ? {} : { descuento: a.discount }),
      ...(a.warranty.trim() ? { garantia: a.warranty.trim() } : {}),
      ...(a.lateReason.trim() ? { motivoTardanza: a.lateReason.trim() } : {}),
    }), this.ui.ANSWER_SAVED);
  }

  discard(quote: Cotizacion): void {
    this.run(this.api.descartar(quote.id, quote.version), this.ui.DISCARDED);
  }

  award(quote: Cotizacion): void {
    const lineas = quote.lineas.filter(l => this.picks[l.id]).map(l => ({
      lineaId: l.id, proveedorId: this.picks[l.id]!,
      ...(this.needsReason(quote, l.id) ? { motivo: this.reasons[l.id]?.trim() ?? '' } : {}),
    }));
    if (!lineas.length || this.warehouse === null || !this.issued) {
      this.error.set(this.ui.AWARD_REQUIRED);
      return;
    }
    this.run(this.api.adjudicar(quote.id, {
      version: quote.version, fechaEmision: toIsoDate(this.issued), bodegaDestinoId: this.warehouse, lineas,
    }), this.ui.AWARDED_NOTICE);
  }

  private run(command: Observable<Cotizacion>, notice: string): void {
    if (this.acting()) return;
    this.acting.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: quote => {
        this.acting.set(false);
        this.voiding.set(false);
        this.answer.set(null);
        this.notice.set(notice);
        this.show(quote);
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.voiding.set(false);
        const fields = Object.fromEntries((readApiError(err).errores ?? []).map(e => [e.campo, e.mensaje]));
        this.answerErrors.set(fields);
        this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
      },
    });
  }

  private show(quote: Cotizacion): void {
    this.quote.set(quote);
    this.picks = {};
    this.reasons = {};
    this.warehouse ??= quote.bodegaId;
    if (quote.estado === 'ABIERTA' && !this.warehouses().length) {
      this.scopeOptions.warehouses(quote.sucursalId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.warehouses.set(warehouseOptions(list)),
        error: () => this.warehouses.set([]),
      });
    }
  }
}
