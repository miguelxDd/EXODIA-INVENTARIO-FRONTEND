import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { forkJoin } from 'rxjs';
import { COMPRAS_UI, DEVOLUCION_UI } from '@core/constants';
import { Devolvible } from '@core/models';
import { DevolucionProveedorService, EquivalenciaCacheService, OrdenCompraService } from '@core/services';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { secondSignatureText } from '@core/utils/second-signature';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-devolucion-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EquivalenciaCacheService],
  imports: [DecimalPipe, FormsModule, RouterLink, ButtonModule, CheckboxModule, InputNumberModule, MessageModule,
    ProgressSpinnerModule, SelectModule, TableModule, TextareaModule, ProductoLabelComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.NEW_TITLE(orderNumber()) }}</h1></div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true"
        [routerLink]="['/compras/ordenes', orderId]" />
    </div>

    <section class="surface-panel">
      @if (error()) { <div role="alert"><p-message severity="error" [text]="error()!" /></div> }

      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (!receipts().length) {
        <p-message severity="info" [text]="ui.NOTHING" />
      } @else {
        <form class="stack" (ngSubmit)="save()">
          <label class="field" for="dev-recepcion">{{ ui.RECEIPT }}
            <p-select inputId="dev-recepcion" name="recepcion" [options]="options()" optionValue="value" optionLabel="label"
              [ngModel]="receiptId()" (ngModelChange)="pick($event)" appendTo="body" />
          </label>

          <p-table [value]="lines()" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr>
                <th>{{ ui.FIELDS.PRODUCT }}</th><th class="num">{{ ui.FIELDS.RECEIVED }}</th>
                <th class="num">{{ ui.FIELDS.RETURNED }}</th><th class="num">{{ ui.FIELDS.AVAILABLE }}</th>
                <th>{{ ui.FIELDS.TO_RETURN }}</th>
              </tr>
            </ng-template>
            <ng-template #body let-row let-i="rowIndex">
              <tr>
                <td><app-producto-label [id]="row.productoId" /> <small class="muted">{{ units.baseName(row.productoId) }}</small></td>
                <td class="num">{{ row.recibida | number: '1.0-6' }}</td>
                <td class="num">{{ row.devuelta | number: '1.0-6' }}</td>
                <td class="num">{{ row.disponible | number: '1.0-6' }}</td>
                <td>
                  <p-inputNumber [name]="'q' + row.lineaRecepcionId" [min]="0" [max]="row.disponible" [maxFractionDigits]="6"
                    [ngModel]="quantities()[row.lineaRecepcionId] ?? null"
                    (onInput)="set(row.lineaRecepcionId, $event.value)" [ariaLabel]="ui.QUANTITY_ARIA(i + 1)" inputStyleClass="qty" />
                </td>
              </tr>
            </ng-template>
          </p-table>

          <label class="field" for="dev-motivo">{{ ui.FIELDS.REASON }}
            <textarea pTextarea id="dev-motivo" name="motivo" rows="2" maxlength="500" [ngModel]="reason()"
              (ngModelChange)="reason.set($event)" required></textarea>
          </label>
          <div>
            <label class="check"><p-checkbox name="reposicion" [binary]="true" [ngModel]="replacement()"
              (ngModelChange)="replacement.set($event)" /> {{ ui.FIELDS.REPLACEMENT }}</label>
            <small class="muted block">{{ ui.REPLACEMENT_HINT }}</small>
          </div>
          @if (invalid()) { <p-message severity="error" role="alert" [text]="invalid()!" /> }
          <div><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /></div>
        </form>
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; max-width: 30rem; }
    .check { display: inline-flex; align-items: center; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .block { display: block; }
    .num { text-align: right; white-space: nowrap; }
  `,
})
export class DevolucionFormPageComponent {
  private readonly api = inject(DevolucionProveedorService);
  private readonly orders = inject(OrdenCompraService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dates = new DatePipe('en-US');
  private idempotencyKey = crypto.randomUUID();
  readonly units = inject(EquivalenciaCacheService);

  readonly ui = DEVOLUCION_UI;
  readonly createdNotice = secondSignatureText(this.ui.CREATED, this.ui.CREATED_EXEMPT);
  readonly common = COMPRAS_UI.COMMON;
  readonly orderId = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('ordenId'));

  readonly orderNumber = signal('');
  readonly receipts = signal<Devolvible[]>([]);
  readonly receiptId = signal<number | null>(null);
  readonly quantities = signal<Partial<Record<number, number>>>({});
  readonly reason = signal('');
  readonly replacement = signal(false);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly invalid = signal<string | null>(null);

  readonly options = computed(() => this.receipts().map(r => ({
    value: r.recepcionId, label: this.ui.RECEIPT_LABEL(this.dates.transform(r.recibidaEn, 'dd/MM/yyyy HH:mm') ?? ''),
  })));
  readonly lines = computed(() => this.receipts().find(r => r.recepcionId === this.receiptId())?.lineas ?? []);

  constructor() {
    // A return always starts from its order.
    if (!this.orderId) {
      void this.router.navigateByUrl('/compras/ordenes', { replaceUrl: true });
      return;
    }
    forkJoin({ order: this.orders.obtener(this.orderId), receipts: this.api.devolvibles(this.orderId) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ order, receipts }) => {
          this.orderNumber.set(order.numero);
          const available = receipts.filter(r => r.lineas.some(l => l.disponible > 0));
          this.receipts.set(available);
          this.units.ensure(available.flatMap(r => r.lineas.map(l => l.productoId)));
          this.receiptId.set(available[0]?.recepcionId ?? null);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }

  pick(id: number): void {
    this.receiptId.set(id);
    this.quantities.set({});
  }

  set(line: number, value: number | string | null | undefined): void {
    this.quantities.update(current => ({ ...current, [line]: Number(value ?? 0) }));
  }

  save(): void {
    if (this.saving()) return;
    const lineas = this.lines().map(l => ({ lineaRecepcionId: l.lineaRecepcionId, cantidad: this.quantities()[l.lineaRecepcionId] ?? 0, max: l.disponible }))
      .filter(l => l.cantidad > 0);
    const problem = !lineas.length ? this.ui.REQUIRED_QUANTITY
      : lineas.some(l => l.cantidad > l.max) ? this.ui.EXCEEDS
        : !this.reason().trim() ? `${this.ui.FIELDS.REASON}: ${this.ui.NOTE.REQUIRED}` : null;
    this.invalid.set(problem);
    if (problem) return;
    this.saving.set(true);
    this.error.set(null);
    this.api.crear({
      recepcionId: this.receiptId()!, motivo: this.reason().trim(), esperaReposicion: this.replacement(),
      lineas: lineas.map(({ lineaRecepcionId, cantidad }) => ({ lineaRecepcionId, cantidad })),
    }, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => void this.router.navigate(['/compras/devoluciones', created.id], { state: { notice: this.createdNotice() } }),
      error: (err: UiError) => {
        if (err.status && err.status < 500) this.idempotencyKey = crypto.randomUUID();
        this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
        this.saving.set(false);
      },
    });
  }
}
