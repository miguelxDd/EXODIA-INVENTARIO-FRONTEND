import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { Observable, forkJoin } from 'rxjs';
import { COMPRAS_UI, COTIZACION_UI, ORDEN_ESTADO_LABELS, SOLICITUD_UI } from '@core/constants';
import { SolicitudCompra } from '@core/models';
import { SessionService, ScopeOptionsService, SolicitudCompraService } from '@core/services';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';
import { DimensionesCompraService } from '../dimensiones-compra.service';

@Component({
  selector: 'app-solicitud-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule,
    MessageModule, ProgressSpinnerModule, SelectModule, TableModule, TagModule, TextareaModule, BodegaLabelComponent,
    ProductoLabelComponent, TerceroLabelComponent, TerceroPickerComponent, UsuarioNombreComponent, RequiereDirective,
    IsoDatePipe, CurrencyPipe, DatePipe, MotivoDialogComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ request()?.numero }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/solicitudes" />
    </div>

    <section class="surface-panel">
      @if (notice()) { <div role="status"><p-message severity="success" [text]="notice()!" /></div> }
      @if (error()) { <div role="alert"><p-message severity="error" [text]="error()!" /></div> }

      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (request(); as r) {
        <div class="stack">
          <div class="actions">
            <p-tag [value]="ui.STATES[r.estado]" [severity]="ui.SEVERITY[r.estado]" />
            @if (r.estado === 'BORRADOR') {
              <ng-container *appRequiere="'compras.solicitud.crear'">
                <p-button [label]="ui.EDIT" icon="pi pi-pencil" severity="secondary" [outlined]="true"
                  [routerLink]="['/compras/solicitudes', r.id, 'editar']" />
                <p-button [label]="ui.SEND" icon="pi pi-send" [loading]="acting()" (onClick)="send(r)" />
              </ng-container>
            }
            @if (r.estado === 'ENVIADA' && !r.propia) {
              <ng-container *appRequiere="'compras.solicitud.aprobar'">
                <p-button [label]="ui.APPROVE" icon="pi pi-check" [loading]="acting()" (onClick)="approve(r)" />
                <p-button [label]="ui.REJECT" icon="pi pi-times" severity="danger" [outlined]="true" (onClick)="ask('reject')" />
              </ng-container>
            }
            @if (r.estado === 'APROBADA' || r.estado === 'PARCIAL') {
              <p-button *appRequiere="'compras.cotizacion.gestionar'" [label]="quoteLabel" icon="pi pi-list-check"
                severity="secondary" [outlined]="true" routerLink="/compras/cotizaciones/nueva" [queryParams]="{ solicitudId: r.id }" />
            }
            @if (r.estado === 'APROBADA' || r.estado === 'PARCIAL') {
              <p-button *appRequiere="'compras.solicitud.crear'" [label]="ui.CLOSE" icon="pi pi-lock" severity="secondary"
                [outlined]="true" (onClick)="closing.set(true)" />
            }
            @if (r.estado === 'BORRADOR' || r.estado === 'ENVIADA' || r.estado === 'APROBADA') {
              <p-button *appRequiere="'compras.solicitud.crear'" [label]="ui.CANCEL" icon="pi pi-ban" severity="secondary"
                [text]="true" (onClick)="ask('cancel')" />
            }
          </div>
          @if (r.estado === 'ENVIADA' && r.propia) { <p-message severity="info" [text]="ui.OWN" /> }

          @if (asking()) {
            <div class="stack narrow">
              <label class="field" for="sc-razon">{{ ui.FIELDS.REASON }}
                <textarea pTextarea id="sc-razon" rows="2" maxlength="500" [(ngModel)]="reason"></textarea>
              </label>
              <div class="actions">
                <p-button [label]="asking() === 'reject' ? ui.REJECT : ui.CANCEL" severity="danger" [loading]="acting()"
                  (onClick)="resolve(r)" />
                <p-button [label]="ui.KEEP" severity="secondary" [text]="true" (onClick)="asking.set(null)" />
              </div>
            </div>
          }

          <dl class="summary">
            <div><dt>{{ ui.FIELDS.BRANCH }}</dt><dd>{{ r.sucursalNombre ?? common.UNKNOWN_BRANCH }}</dd></div>
            <div><dt>{{ ui.FIELDS.WAREHOUSE }}</dt><dd>
              @if (r.bodegaId !== null) { <app-bodega-label [id]="r.bodegaId" /> } @else { {{ common.NO_VALUE }} }
            </dd></div>
            <div><dt>{{ ui.FIELDS.NEEDED }}</dt><dd>{{ r.fechaRequerida | isoDate }}</dd></div>
            <div><dt>{{ ui.FIELDS.REQUESTED_BY }}</dt><dd><app-usuario-nombre [id]="r.creadoPor" /></dd></div>
            @if (r.resueltaPor !== null) {
              <div><dt>{{ ui.FIELDS.RESOLVED_BY }}</dt><dd><app-usuario-nombre [id]="r.resueltaPor" /></dd></div>
            }
            @if (r.prioridad) { <div><dt>{{ ui.PRIORITY }}</dt><dd>{{ ui.PRIORITIES[r.prioridad] }}</dd></div> }
            @if (r.departamento) { <div><dt>{{ ui.FIELDS.DEPARTMENT }}</dt><dd>{{ r.departamento }}</dd></div> }
            @if (r.centroCostoId) { <div><dt>{{ ui.FIELDS.COST_CENTER }}</dt><dd>{{ dimensionName(r.centroCostoId) }}</dd></div> }
            @if (r.proyectoId) { <div><dt>{{ ui.FIELDS.PROJECT }}</dt><dd>{{ dimensionName(r.proyectoId) }}</dd></div> }
            @if (r.montoEstimado) {
              <div><dt>{{ ui.FIELDS.ESTIMATED_TOTAL }}</dt><dd>{{ r.montoEstimado | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            }
            @if (r.estado === 'CERRADA') {
              <div><dt>{{ ui.FIELDS.CLOSED_BY }}</dt><dd><app-usuario-nombre [id]="r.cerradaPor" /></dd></div>
              <div><dt>{{ ui.FIELDS.CLOSED_ON }}</dt><dd>{{ r.cerradaEn | date: 'dd/MM/yyyy HH:mm' }}</dd></div>
              <div class="wide"><dt>{{ ui.FIELDS.CLOSE_REASON }}</dt><dd>{{ r.motivoCierre }}</dd></div>
            }
            <div class="wide"><dt>{{ ui.FIELDS.REASON }}</dt><dd>{{ r.motivo }}</dd></div>
            @if (r.motivoResolucion) {
              <div class="wide"><dt>{{ ui.FIELDS.RESOLUTION }}</dt><dd>{{ r.motivoResolucion }}</dd></div>
            }
          </dl>

          <section aria-labelledby="sc-lineas">
            <h2 id="sc-lineas">{{ ui.LINES }}</h2>
            <p-table [value]="r.lineas" styleClass="p-datatable-sm" [scrollable]="true">
              <ng-template #header>
                <tr>
                  <th>{{ ui.FIELDS.PRODUCT }}</th><th class="num">{{ ui.FIELDS.QUANTITY }}</th>
                  <th class="num">{{ ui.FIELDS.PENDING }}</th><th class="num">{{ ui.FIELDS.ESTIMATED_PRICE }}</th><th>{{ ui.FIELDS.SUGGESTED }}</th>
                </tr>
              </ng-template>
              <ng-template #body let-line>
                <tr>
                  <td><app-producto-label [id]="line.productoId" /></td>
                  <td class="num">{{ line.cantidad | number: '1.0-6' }} {{ line.unidadNombre }}</td>
                  <td class="num">{{ line.pendiente | number: '1.0-6' }}</td>
                  <td class="num">{{ (line.precioEstimado | currency: 'USD' : 'symbol' : '1.2-6') ?? common.NO_VALUE }}</td>
                  <td>
                    @if (line.proveedorSugeridoId !== null) { <app-tercero-label [id]="line.proveedorSugeridoId" /> }
                    @else { {{ common.NO_VALUE }} }
                  </td>
                </tr>
              </ng-template>
            </p-table>
          </section>

          @if (r.estado === 'APROBADA' || r.estado === 'PARCIAL') {
            <form class="stack" *appRequiere="'compras.orden.crear'" (ngSubmit)="convert(r)" aria-labelledby="sc-convertir">
              <div><h2 id="sc-convertir">{{ ui.CONVERT }}</h2><small class="muted">{{ ui.CONVERT_HINT }}</small></div>
              <div class="grid">
                <div class="field"><label for="sc-proveedor">{{ ui.SUPPLIER }}</label>
                  <app-tercero-picker inputId="sc-proveedor" partyRole="PROVEEDOR" name="proveedor" [(ngModel)]="supplier" />
                </div>
                <label class="field" for="sc-destino">{{ ui.FIELDS.WAREHOUSE }}
                  <p-select inputId="sc-destino" name="bodega" [options]="warehouses()" optionLabel="label" optionValue="id"
                    [(ngModel)]="warehouse" [filter]="true" filterBy="label" appendTo="body" />
                </label>
                <label class="field" for="sc-emision">{{ ui.ISSUE_DATE }}
                  <p-datepicker appFechaInicial inputId="sc-emision" name="emision" dateFormat="dd/mm/yy" [showIcon]="true" [(ngModel)]="issued"
                    appendTo="body" />
                </label>
              </div>
              @for (line of r.lineas; track line.id; let i = $index) {
                @if (line.pendiente > 0) {
                  <div class="line">
                    <span class="name"><app-producto-label [id]="line.productoId" /> <small class="muted">{{ line.unidadNombre }}</small></span>
                    <label class="field">{{ ui.FIELDS.TO_ORDER }}
                      <p-inputNumber [name]="'q' + line.id" [min]="0" [max]="line.pendiente" [maxFractionDigits]="6" [useGrouping]="false"
                        [ngModel]="quantities[line.id] ?? null" (onInput)="quantities[line.id] = amount($event.value)" />
                    </label>
                    <label class="field">{{ ui.FIELDS.PRICE }}
                      <p-inputNumber [name]="'p' + line.id" [min]="0" mode="currency" currency="USD" locale="en-US"
                        [maxFractionDigits]="6" [minFractionDigits]="2" [ngModel]="prices[line.id] ?? null"
                        (onInput)="prices[line.id] = amount($event.value)" />
                    </label>
                  </div>
                }
              }
              <div><p-button type="submit" [label]="ui.CONVERT" icon="pi pi-file-edit" [loading]="acting()" /></div>
            </form>
          }

          <section aria-labelledby="sc-ordenes">
            <h2 id="sc-ordenes">{{ ui.ORDERS }}</h2>
            @if (r.ordenes.length) {
              <ul class="orders">
                @for (o of r.ordenes; track o.id) {
                  <li><a [routerLink]="['/compras/ordenes', o.id]">{{ o.numero }}</a> · <app-tercero-label [id]="o.proveedorId" />
                    · {{ orderStates[o.estado] }}</li>
                }
              </ul>
            } @else {
              <p class="muted">{{ ui.NO_ORDERS }}</p>
            }
          </section>
        </div>
      }
    </section>

    @if (closing() && request(); as r) {
      <app-motivo-dialog [visible]="true" (visibleChange)="closing.set(false)" [heading]="ui.CLOSE_HEADING(r.numero)"
        [help]="ui.CLOSE_HELP" [confirmLabel]="ui.CLOSE" [maxLength]="500" [busy]="acting()" (confirmed)="close(r, $event)" />
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .narrow { max-width: 30rem; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.75rem; margin: 0; }
    .summary dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .summary dd { margin: 0; }
    .wide { grid-column: 1 / -1; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
    .line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
    .name { flex: 1 1 14rem; }
    .name small { margin-left: 0.35rem; }
    h2 { font-size: 1.1rem; margin: 0 0 0.35rem; }
    .muted { color: var(--p-text-muted-color); }
    .num { text-align: right; white-space: nowrap; }
    .orders { margin: 0; padding-left: 1.2rem; }
  `,
})
export class SolicitudDetailPageComponent {
  private readonly api = inject(SolicitudCompraService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dimensionApi = inject(DimensionesCompraService);
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  readonly ui = SOLICITUD_UI;
  readonly quoteLabel = COTIZACION_UI.QUOTE;
  readonly common = COMPRAS_UI.COMMON;
  readonly orderStates = ORDEN_ESTADO_LABELS;
  readonly request = signal<SolicitudCompra | null>(null);
  readonly warehouses = signal<{ id: number; label: string }[]>([]);
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(
    (this.router.getCurrentNavigation()?.extras.state?.['notice'] as string | undefined) ?? null);
  readonly asking = signal<'reject' | 'cancel' | null>(null);
  readonly closing = signal(false);
  private readonly dimensions = signal<ReadonlyMap<number, string>>(new Map());

  reason = '';
  supplier: number | null = null;
  warehouse: number | null = null;
  issued: Date | null = businessNow();
  quantities: Partial<Record<number, number>> = {};
  prices: Partial<Record<number, number>> = {};

  constructor() { this.load(); }

  amount(value: number | string | null | undefined): number { return Number(value ?? 0); }

  close(r: SolicitudCompra, motivo: string): void {
    this.run(this.api.cerrar(r.id, r.version, motivo), this.ui.CLOSED);
  }

  dimensionName(id: number): string {
    return this.dimensions().get(id) ?? this.ui.DIMENSION_UNKNOWN;
  }

  send(r: SolicitudCompra): void { this.run(this.api.enviar(r.id, r.version), this.ui.SENT); }

  approve(r: SolicitudCompra): void { this.run(this.api.aprobar(r.id, r.version), this.ui.APPROVED); }

  ask(action: 'reject' | 'cancel'): void {
    this.reason = '';
    this.asking.set(action);
  }

  resolve(r: SolicitudCompra): void {
    const reason = this.reason.trim();
    if (!reason) {
      this.error.set(this.ui.REASON_REQUIRED);
      return;
    }
    const reject = this.asking() === 'reject';
    this.run(reject ? this.api.rechazar(r.id, r.version, reason) : this.api.cancelar(r.id, r.version, reason),
      reject ? this.ui.REJECTED : this.ui.CANCELLED);
  }

  convert(r: SolicitudCompra): void {
    if (this.acting()) return;
    const lineas = r.lineas
      .map(l => ({ lineaId: l.id, cantidad: this.quantities[l.id] ?? 0, precioUnitario: this.prices[l.id], max: l.pendiente }))
      .filter(l => l.cantidad > 0);
    if (this.supplier === null || this.warehouse === null || !this.issued || !lineas.length
      || lineas.some(l => l.precioUnitario === undefined)) {
      this.error.set(this.ui.CONVERT_REQUIRED);
      return;
    }
    if (lineas.some(l => l.cantidad > l.max)) {
      this.error.set(this.ui.EXCEEDS);
      return;
    }
    const request = {
      proveedorId: this.supplier, bodegaDestinoId: this.warehouse, fechaEmision: toIsoDate(this.issued),
      lineas: lineas.map(l => ({ lineaId: l.lineaId, cantidad: l.cantidad, precioUnitario: l.precioUnitario! })),
    };
    const serialized = JSON.stringify(request);
    if (serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.acting.set(true);
    this.error.set(null);
    this.api.ordenar(r.id, request, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => void this.router.navigate(['/compras/ordenes', order.id]),
      error: (err: UiError) => this.fail(err),
    });
  }

  private run(command: Observable<SolicitudCompra>, notice: string): void {
    if (this.acting()) return;
    this.acting.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.acting.set(false);
        this.asking.set(null);
        this.closing.set(false);
        this.notice.set(notice);
        this.show(updated);
      },
      error: (err: UiError) => this.fail(err),
    });
  }

  private fail(err: UiError): void {
    this.acting.set(false);
    this.closing.set(false);
    this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
    // The request on screen is old: show what is stored.
    if (err.status === 409) this.load();
  }

  private load(): void {
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: request => {
        this.show(request);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  private show(request: SolicitudCompra): void {
    this.request.set(request);
    this.loadDimensions(request);
    this.quantities = Object.fromEntries(request.lineas.map(l => [l.id, l.pendiente]));
    this.warehouse ??= request.bodegaId;
    if ((request.estado === 'APROBADA' || request.estado === 'PARCIAL') && !this.warehouses().length) {
      this.scopeOptions.warehouses(request.sucursalId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.warehouses.set(warehouseOptions(list)),
        error: () => this.warehouses.set([]),
      });
    }
  }

  private loadDimensions(request: SolicitudCompra): void {
    if (!(request.centroCostoId || request.proyectoId) || !this.dimensionApi.allowed()) return;
    forkJoin([this.dimensionApi.nombres('CENTRO_COSTO'), this.dimensionApi.nombres('PROYECTO')]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: lists => this.dimensions.set(new Map(lists.flat().map(d => [d.id, `${d.codigo} · ${d.nombre}`]))),
      error: () => this.dimensions.set(new Map()),
    });
  }
}
