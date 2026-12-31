import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { NOTAS_UI } from '@core/constants';
import { CuentaResumen, NotaCreditoSaldo } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';

@Component({
  selector: 'app-notas-saldo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, FormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TableModule,
    ToastModule, RequiereDirective],
  template: `
    <p-toast />
    @if (notes().length) {
      <section class="surface-panel" aria-labelledby="cxp-credit">
        <h2 id="cxp-credit">{{ ui.TITLE }}</h2>
        <p-table [value]="notes()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.NUMBER }}</th><th>{{ ui.DOCUMENT }}</th><th class="num">{{ ui.TOTAL }}</th>
              <th class="num">{{ ui.BALANCE }}</th><th></th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.referencia }}</td>
              <td>{{ row.numeroDocumento }}</td>
              <td class="num">{{ row.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ row.saldo | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td><p-button *appRequiere="'finanzas.pago.registrar'" [label]="ui.APPLY" size="small" severity="secondary"
                (onClick)="open(row)" /></td>
            </tr>
          </ng-template>
        </p-table>
      </section>
    }

    <p-dialog [header]="ui.APPLY_TITLE(note()?.referencia ?? '')" [visible]="!!note()" (visibleChange)="note.set(null)"
      [modal]="true" [draggable]="false" styleClass="dialog-sm">
      <form class="form" (ngSubmit)="apply()">
        @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
        @if (!options().length) {
          <p-message severity="info" [text]="ui.NO_INVOICES" />
        } @else {
          <label class="field" for="nota-factura">{{ ui.INVOICE }}
            <p-select inputId="nota-factura" name="factura" [options]="options()" optionValue="value" optionLabel="label"
              [ngModel]="invoiceId()" (ngModelChange)="pick($event)" [placeholder]="ui.INVOICE_PLACEHOLDER" appendTo="body" />
          </label>
          <label class="field" for="nota-importe">{{ ui.AMOUNT }}
            <p-inputNumber inputId="nota-importe" name="importe" mode="currency" currency="USD" [min]="0"
              [ngModel]="amount()" (onInput)="type($event.value)" />
          </label>
        }
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="note.set(null)" />
        <p-button type="button" [label]="ui.APPLY" [disabled]="!options().length" [loading]="saving()" (onClick)="apply()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; }
  `,
})
export class NotasSaldoComponent implements OnInit {
  private readonly api = inject(CuentaPorPagarService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private idempotencyKey = crypto.randomUUID();

  readonly supplierId = input.required<number>();
  readonly applied = output<void>();

  readonly ui = NOTAS_UI;
  readonly notes = signal<NotaCreditoSaldo[]>([]);
  readonly invoices = signal<CuentaResumen[]>([]);
  readonly note = signal<NotaCreditoSaldo | null>(null);
  readonly invoiceId = signal<number | null>(null);
  readonly amount = signal<number | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly options = computed(() => {
    const money = new CurrencyPipe('en-US');
    return this.invoices().map(i => ({
      value: i.id, label: this.ui.INVOICE_OPTION(`${i.referencia} · ${i.numeroDocumento}`, money.transform(i.saldo, 'USD') ?? ''),
    }));
  });

  ngOnInit(): void { this.load(); }

  open(note: NotaCreditoSaldo): void {
    this.note.set(note);
    this.invoiceId.set(null);
    this.amount.set(null);
    this.error.set(null);
    this.api.listar({ proveedorId: this.supplierId(), conSaldo: true }, 0, 100)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => this.invoices.set(page.contenido),
        error: () => this.error.set(this.ui.ERROR),
      });
  }

  pick(id: number): void {
    this.invoiceId.set(id);
    const invoice = this.invoices().find(i => i.id === id);
    this.amount.set(invoice ? Math.min(invoice.saldo, this.note()!.saldo) : null);
  }

  type(value: number | string | null | undefined): void {
    this.amount.set(value === null || value === undefined || value === '' ? null : Number(value));
  }

  apply(): void {
    const note = this.note();
    const invoice = this.invoices().find(i => i.id === this.invoiceId());
    const amount = this.amount();
    if (!note || this.saving()) return;
    if (!invoice || !amount || amount <= 0 || amount > note.saldo || amount > invoice.saldo) {
      this.error.set(this.ui.AMOUNT_RANGE);
      return;
    }
    this.saving.set(true);
    this.api.aplicarNota(note.id, invoice.id, amount, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.idempotencyKey = crypto.randomUUID();
        this.saving.set(false);
        this.note.set(null);
        this.toast.add({ severity: 'success', summary: this.ui.APPLIED });
        this.load();
        this.applied.emit();
      },
      error: (err: { status?: number }) => {
        if (err.status && err.status < 500) this.idempotencyKey = crypto.randomUUID();
        this.saving.set(false);
        this.error.set(this.ui.ERROR);
      },
    });
  }

  private load(): void {
    this.api.notasConSaldo(this.supplierId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => this.notes.set(page.contenido),
      error: () => this.notes.set([]),
    });
  }
}
