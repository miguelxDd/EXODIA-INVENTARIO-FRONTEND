import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { Observable } from 'rxjs';
import { COMPRAS_UI } from '@core/constants';
import { OrdenCompra } from '@core/models';
import { BodegaService, OrdenCompraService, ProductoCacheService, SessionService, TerceroService } from '@core/services';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { IsoDatePipe } from './iso-date.pipe';
import { OrdenEstadoTagComponent } from './orden-estado-tag.component';
import { UiError, serverDetail } from './orden-utils';

type ReceiptLine = FormGroup<{ productoId: FormControl<number>; cantidad: FormControl<number | null> }>;

@Component({
  selector: 'app-orden-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [
    ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputNumberModule, MessageModule,
    ProgressSpinnerModule, TableModule, ToastModule, CurrencyPipe, DecimalPipe, IsoDatePipe, OrdenEstadoTagComponent,
    ProductoLabelComponent,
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

        <div class="actions" role="group" [attr.aria-label]="common.ACTIONS">
          @if (canEdit()) {
            <p-button [label]="ui.EDIT" icon="pi pi-pencil" severity="secondary" (onClick)="edit()" />
          }
          @if (canApprove()) {
            <p-button [label]="ui.APPROVE" icon="pi pi-check" [loading]="acting()" (onClick)="confirmApprove()" />
          }
          @if (canReceive()) {
            <p-button [label]="receipt.TITLE" icon="pi pi-download" (onClick)="openReceipt()" />
          }
          @if (canCancel()) {
            <p-button [label]="ui.CANCEL_ORDER" icon="pi pi-times" severity="danger" [outlined]="true"
              [loading]="acting()" (onClick)="confirmCancel()" />
          }
        </div>
        @if (o.estado === 'BORRADOR' && !session.isAdmin()) {
          <small class="muted">{{ ui.APPROVE_ADMIN_ONLY }}</small>
        }
        @if (cancelBlocked()) { <small class="muted">{{ ui.CANCEL_BLOCKED }}</small> }

        <dl class="summary">
          <div><dt>{{ ui.SUPPLIER }}</dt><dd>{{ supplierName() }}</dd></div>
          <div><dt>{{ ui.WAREHOUSE }}</dt><dd>{{ warehouseName() }}</dd></div>
          <div><dt>{{ ui.ISSUE_DATE }}</dt><dd>{{ o.fechaEmision | isoDate }}</dd></div>
          <div><dt>{{ ui.EXPECTED_DATE }}</dt><dd>{{ o.fechaEntregaEsperada | isoDate }}</dd></div>
          <div><dt>{{ ui.TOTAL }}</dt><dd><strong>{{ o.total | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
          <div><dt>{{ ui.PENDING_TOTAL }}</dt><dd><strong>{{ pending() | number: '1.0-4' }}</strong></dd></div>
          <div class="wide"><dt>{{ ui.NOTES }}</dt><dd>{{ o.observaciones || common.NO_VALUE }}</dd></div>
        </dl>

        <section aria-labelledby="oc-det-lines">
          <h2 id="oc-det-lines">{{ ui.LINES }}</h2>
          <p-table [value]="o.lineas" styleClass="p-datatable-sm" [scrollable]="true">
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
                <td><app-producto-label [id]="line.productoId" /></td>
                <td class="num">{{ line.cantidad | number: '1.0-4' }}</td>
                <td class="num">{{ line.cantidadRecibida | number: '1.0-4' }}</td>
                <td class="num"><strong>{{ line.saldo | number: '1.0-4' }}</strong></td>
                <td class="num">{{ line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
                <td class="num">{{ line.cantidad * line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              </tr>
            </ng-template>
            <ng-template #emptymessage>
              <tr><td colspan="6" class="empty-msg">{{ ui.LINES_EMPTY }}</td></tr>
            </ng-template>
          </p-table>
        </section>
      </div>

      <p-dialog [header]="receipt.TITLE" [(visible)]="receiptVisible" [modal]="true"
        [style]="{ width: 'min(640px, 94vw)' }" (onHide)="closeReceipt()">
        <form [formGroup]="receiptForm" (ngSubmit)="submitReceipt()" id="receipt-form" class="stack">
          <p class="muted">{{ receipt.HINT }}</p>
          @if (receiptError()) { <p-message severity="error" [text]="receiptError()!" role="alert" /> }
          <div formArrayName="lineas" class="receipt-lines">
            @for (line of receiptLines.controls; track line; let i = $index) {
              <div class="receipt-line" [formGroupName]="i">
                <label [for]="'rec-' + i">
                  <strong><app-producto-label [id]="line.controls.productoId.value" /></strong><br />
                  <small class="muted">{{ receipt.MAX }} {{ balanceOf(line.controls.productoId.value) | number: '1.0-4' }}</small>
                </label>
                <p-inputNumber [inputId]="'rec-' + i" formControlName="cantidad" [min]="0"
                  [max]="balanceOf(line.controls.productoId.value)" [maxFractionDigits]="4" [useGrouping]="false"
                  [ariaLabel]="receipt.QUANTITY + ' ' + productName(line.controls.productoId.value)"
                  [invalid]="receiptSubmitted() && line.invalid" [style]="{ width: '100%' }" [inputStyle]="{ width: '100%' }" />
              </div>
            }
          </div>
        </form>
        <ng-template #footer>
          <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="receiptVisible.set(false)" />
          <p-button [label]="receipt.CONFIRM" icon="pi pi-check" type="submit" form="receipt-form" [loading]="receiving()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.25rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; margin: 0; }
    .summary dt { font-size: 0.875rem; color: var(--p-text-muted-color); }
    .summary dd { margin: 0.2rem 0 0; }
    .summary .wide { grid-column: 1 / -1; }
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    .receipt-lines { display: flex; flex-direction: column; gap: 0.75rem; }
    .receipt-line { display: grid; grid-template-columns: minmax(0, 1fr) minmax(7rem, 10rem); gap: 0.75rem; align-items: center; }
    @media (max-width: 30rem) { .receipt-line { grid-template-columns: 1fr; } }
  `,
})
export class OrdenDetailPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ordenes = inject(OrdenCompraService);
  private readonly terceros = inject(TerceroService);
  private readonly bodegas = inject(BodegaService);
  private readonly productCache = inject(ProductoCacheService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);
  readonly session = inject(SessionService);

  readonly ui = COMPRAS_UI.DETAIL;
  readonly receipt = COMPRAS_UI.RECEIPT;
  readonly common = COMPRAS_UI.COMMON;

  private readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly order = signal<OrdenCompra | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly acting = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly receiving = signal(false);
  readonly receiptError = signal<string | null>(null);
  readonly receiptSubmitted = signal(false);
  readonly supplierName = signal<string>(COMPRAS_UI.COMMON.NO_VALUE);
  readonly warehouseName = signal<string>(COMPRAS_UI.COMMON.NO_VALUE);

  readonly receiptVisible = signal(false);
  readonly receiptForm = new FormGroup({ lineas: new FormArray<ReceiptLine>([]) });
  get receiptLines(): FormArray<ReceiptLine> { return this.receiptForm.controls.lineas; }

  readonly pending = computed(() => (this.order()?.lineas ?? []).reduce((sum, line) => sum + line.saldo, 0));
  readonly hasReceipts = computed(() => (this.order()?.lineas ?? []).some(line => line.cantidadRecibida > 0));
  readonly canEdit = computed(() => this.order()?.estado === 'BORRADOR');
  readonly canApprove = computed(() => this.order()?.estado === 'BORRADOR' && this.session.isAdmin());
  readonly canReceive = computed(() => {
    const state = this.order()?.estado;
    return (state === 'APROBADA' || state === 'PARCIAL') && this.pending() > 0;
  });
  readonly canCancel = computed(() => {
    const state = this.order()?.estado;
    return (state === 'BORRADOR' || state === 'APROBADA') && !this.hasReceipts();
  });
  readonly cancelBlocked = computed(() => {
    const state = this.order()?.estado;
    return (state === 'PARCIAL' || (state === 'APROBADA' && this.hasReceipts()));
  });

  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  constructor() {
    const notice = (this.router.getCurrentNavigation()?.extras.state ?? history.state)?.['notice'];
    this.load(typeof notice === 'string' ? notice : undefined);
  }

  productName(id: number): string {
    const entry = this.productCache.entries().get(id);
    return entry ? `${entry.sku} · ${entry.nombre}` : `#${id}`;
  }
  balanceOf(productId: number): number {
    return this.order()?.lineas.find(l => l.productoId === productId)?.saldo ?? 0;
  }

  back(): void { void this.router.navigate(['/compras/ordenes']); }
  edit(): void { void this.router.navigate(['/compras/ordenes', this.orderId, 'editar']); }

  load(notice?: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ordenes.obtener(this.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.order.set(order);
        this.loading.set(false);
        this.resolveNames(order);
        if (notice) { this.toast.add({ severity: 'success', summary: notice }); }
      },
      error: (err: UiError) => {
        this.loadError.set(this.loadMessage(err));
        this.loading.set(false);
      },
    });
  }

  confirmApprove(): void {
    this.confirm.confirm({
      header: this.order()!.numero,
      message: this.ui.CONFIRM_APPROVE,
      icon: 'pi pi-question-circle',
      acceptLabel: this.ui.APPROVE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.run(this.ordenes.aprobar(this.orderId), this.ui.APPROVED),
    });
  }

  confirmCancel(): void {
    this.confirm.confirm({
      header: this.order()!.numero,
      message: this.ui.CONFIRM_CANCEL,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CANCEL_ORDER,
      acceptButtonProps: { severity: 'danger' },
      rejectLabel: this.ui.CONFIRM_KEEP,
      accept: () => this.run(this.ordenes.cancelar(this.orderId), this.ui.CANCELLED),
    });
  }

  openReceipt(): void {
    const order = this.order();
    if (!order) { return; }
    this.receiptLines.clear();
    for (const line of order.lineas.filter(l => l.saldo > 0)) {
      this.receiptLines.push(new FormGroup({
        productoId: new FormControl(line.productoId, { nonNullable: true }),
        cantidad: new FormControl<number | null>(0, [Validators.min(0), Validators.max(line.saldo)]),
      }));
    }
    this.receiptError.set(null);
    this.receiptSubmitted.set(false);
    this.idempotencyKey = crypto.randomUUID();
    this.lastSubmitted = '';
    this.receiptVisible.set(true);
  }

  closeReceipt(): void { this.receiptError.set(null); }

  submitReceipt(): void {
    this.receiptSubmitted.set(true);
    this.receiptError.set(null);
    if (this.receiptForm.invalid) { this.receiptError.set(this.receipt.OVER_BALANCE); return; }
    const lineas = this.receiptLines.getRawValue()
      .filter(l => (l.cantidad ?? 0) > 0)
      .map(l => ({ productoId: l.productoId, cantidad: l.cantidad! }));
    if (lineas.length === 0) { this.receiptError.set(this.receipt.NOTHING); return; }
    const serialized = JSON.stringify(lineas);
    if (serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.receiving.set(true);
    this.ordenes.recibir(this.orderId, { lineas }, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.receiving.set(false);
        this.receiptVisible.set(false);
        this.toast.add({
          severity: 'success',
          summary: result.estadoOrden === 'RECIBIDA' ? this.receipt.SUCCESS_DONE : this.receipt.SUCCESS,
        });
        this.refresh();
      },
      error: (err: UiError) => {
        this.receiving.set(false);
        this.receiptError.set(this.receiptMessage(err));
        if (err.status === 409) { this.refresh(); }
      },
    });
  }

  private run(action$: Observable<OrdenCompra>, successMessage: string): void {
    this.acting.set(true);
    this.actionError.set(null);
    action$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.acting.set(false);
        this.order.set(order);
        this.toast.add({ severity: 'success', summary: successMessage });
      },
      error: (err: UiError) => {
        this.acting.set(false);
        if (err.status === 409) {
          this.actionError.set(this.ui.ACTION_CONFLICT);
          this.refresh();
        } else if (err.status === 403) {
          this.actionError.set(this.common.FORBIDDEN_HINT);
        } else {
          this.actionError.set(err.userMessage ?? this.ui.ACTION_ERROR);
        }
      },
    });
  }

  // Reload silently so a 409 or a new receipt shows the current state without the page spinner.
  private refresh(): void {
    this.ordenes.obtener(this.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => this.order.set(order),
      error: () => undefined,
    });
  }

  private loadMessage(err: UiError): string {
    if (err.status === 404) { return this.ui.NOT_FOUND; }
    if (err.status === 403) { return this.common.FORBIDDEN_HINT; }
    return err.userMessage ?? this.ui.LOAD_ERROR;
  }

  private receiptMessage(err: UiError): string {
    const detail = serverDetail(err);
    const suffix = detail ? ` (${detail})` : '';
    if (err.status === 409) { return this.receipt.CONFLICT_HINT + suffix; }
    if (err.status === 404) { return this.receipt.NOT_FOUND_HINT + suffix; }
    if (err.status === 403) { return this.common.FORBIDDEN_HINT; }
    return err.userMessage ?? this.receipt.SAVE_ERROR;
  }

  private resolveNames(order: OrdenCompra): void {
    this.productCache.ensure(order.lineas.map(l => l.productoId));
    const supplierId = `#${order.proveedorId}`;
    this.supplierName.set(supplierId);
    this.warehouseName.set(`#${order.bodegaDestinoId}`);
    if (this.session.canReadCatalog()) {
      this.terceros.obtenerPorId(order.proveedorId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: t => this.supplierName.set(`${t.numDocumento} · ${t.nombre}`),
        error: () => undefined,
      });
    }
    if (this.session.can('inventario')) {
      this.bodegas.obtenerPorId(order.bodegaDestinoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: b => this.warehouseName.set(b.nombre),
        error: () => undefined,
      });
    }
  }
}
