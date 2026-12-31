import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { Observable, Subscription } from 'rxjs';
import { VENTAS_COBRO_UI } from '@core/constants';
import { CobroVenta, CobrosVenta, FormaCobroVenta, Venta } from '@core/models';
import { SessionService, VentaCajaService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UiError, errorText, longDateTime, serverDetail } from './venta-utils';

@Component({
  selector: 'app-venta-cobros',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule,
    SelectModule, TableModule, TagModule, TextareaModule, RequiereDirective],
  template: `
    <section aria-labelledby="ve-det-payments" class="stack surface-panel">
      <h2 id="ve-det-payments">{{ ui.TITLE }}</h2>
      @if (loadError()) {
        <div class="row" role="alert">
          <p-message severity="warn" [text]="loadError()!" />
          <p-button type="button" label="Reintentar" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      }
      @if (notice()) { <p-message severity="info" [text]="notice()!" role="status" /> }
      @if (state(); as s) {
        <dl class="figures">
          <div><dt>{{ ui.VALUE }}</dt><dd>{{ s.valor | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          <div><dt>{{ ui.CHARGED }}</dt><dd>{{ s.cobrado | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          <div><dt>{{ ui.PENDING }}</dt><dd>{{ s.pendiente | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          @if (s.porReintegrar > 0) { <div><dt>{{ ui.TO_REFUND }}</dt><dd>{{ s.porReintegrar | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
        </dl>
        @if (rows().length) {
          <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr>
                <th>{{ ui.COLUMNS.DATE }}</th><th>{{ ui.COLUMNS.FORM }}</th><th>{{ ui.COLUMNS.DETAIL }}</th>
                <th>{{ ui.COLUMNS.STATE }}</th><th class="num">{{ ui.COLUMNS.AMOUNT }}</th><th></th>
              </tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>{{ row.date }}</td>
                <td>{{ row.formLabel }}</td>
                <td>{{ row.reference }}@if (row.error) { <small class="block field-error">{{ row.error }}</small> }</td>
                <td><p-tag [value]="row.stateLabel" [severity]="row.severity" /></td>
                <td class="num">{{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }}
                  @if (row.devuelto) { <small class="block muted">{{ ui.RETURNED((row.devuelto | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}</small> }
                </td>
                <td>
                  @if (row.refundable) {
                    <p-button *appRequiere="'ventas.cobro.reintegrar'" [label]="ui.REFUND" size="small" severity="secondary" [outlined]="true"
                      (onClick)="openRefund(row)" />
                  }
                </td>
              </tr>
            </ng-template>
          </p-table>
        } @else { <p class="muted">{{ ui.EMPTY }}</p> }
        @if (canCharge()) {
          <div><p-button [label]="ui.CHARGE" icon="pi pi-wallet" (onClick)="openCharge()" /></div>
        }
      }
    </section>

    @if (charging()) {
      <p-dialog [header]="ui.DIALOG(sale().numero)" [visible]="true" (visibleChange)="charging.set(false)" [modal]="true" styleClass="dialog-sm">
        <div class="stack">
          <p class="muted">{{ ui.HINT }}</p>
          @if (dialogError()) {
            <p-message severity="error" [text]="dialogError()!" role="alert" />
            @if (noShift()) { <small class="muted">{{ ui.OPEN_SHIFT }}</small> }
          }
          <div class="form-field">
            <label for="co-forma">{{ ui.FORM }}</label>
            <p-select inputId="co-forma" [options]="forms" optionLabel="label" optionValue="value" appendTo="body" [ngModel]="form()"
              (ngModelChange)="form.set($event)" />
          </div>
          <div class="form-field">
            <label for="co-importe">{{ ui.AMOUNT }}</label>
            <p-inputNumber inputId="co-importe" mode="currency" currency="USD" locale="en-US" [min]="0" [max]="state()?.pendiente ?? 0"
              [ngModel]="amount()" (ngModelChange)="amount.set($event)" />
          </div>
          @if (form() === 'TARJETA') {
            <div class="form-field">
              <label for="co-token">{{ ui.TOKEN }}</label>
              <input pInputText id="co-token" maxlength="120" autocomplete="off" [ngModel]="token()" (ngModelChange)="token.set($event)" />
              <small class="muted">{{ ui.TOKEN_HINT }}</small>
            </div>
          }
          @if (form() === 'TRANSFERENCIA' || form() === 'CHEQUE') {
            <div class="form-field">
              <label for="co-ref">{{ ui.REFERENCE }}</label>
              <input pInputText id="co-ref" maxlength="50" autocomplete="off" [ngModel]="reference()" (ngModelChange)="reference.set($event)" />
              <small class="muted">{{ ui.REFERENCE_HINT }}</small>
            </div>
          }
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="charging.set(false)" />
          <p-button type="button" [label]="ui.SEND" [loading]="sending()" [disabled]="!chargeReady()" (onClick)="charge()" />
        </ng-template>
      </p-dialog>
    }

    @if (refunding(); as payment) {
      <p-dialog [header]="ui.REFUND_TITLE" [visible]="true" (visibleChange)="refunding.set(null)" [modal]="true" styleClass="dialog-sm">
        <div class="stack">
          <p class="muted">{{ ui.REFUND_HINT }}</p>
          <p>{{ payment.formLabel }} · {{ payment.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</p>
          @if (dialogError()) {
            <p-message severity="error" [text]="dialogError()!" role="alert" />
            @if (noShift()) { <small class="muted">{{ ui.OPEN_SHIFT }}</small> }
          }
          <div class="form-field">
            <label for="co-motivo">{{ ui.REASON }}</label>
            <textarea pTextarea id="co-motivo" rows="2" maxlength="250" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
          </div>
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="refunding.set(null)" />
          <p-button type="button" [label]="ui.REFUND" [loading]="sending()" [disabled]="sending() || !reason().trim()" (onClick)="refund()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    :host { display: block; }
    h2 { margin: 0; font-size: 1.15rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .figures { display: flex; flex-wrap: wrap; gap: 1.5rem; margin: 0; }
    .figures dt { font-size: 0.875rem; color: var(--p-text-muted-color); }
    .figures dd { margin: 0; font-weight: 600; }
    .num { text-align: right; white-space: nowrap; }
    .block { display: block; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
  `,
})
export class VentaCobrosComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly caja = inject(VentaCajaService);
  private readonly session = inject(SessionService);

  readonly sale = input.required<Venta>();
  readonly charged = output<void>();

  readonly ui = VENTAS_COBRO_UI;
  readonly forms = (Object.keys(VENTAS_COBRO_UI.FORMS) as FormaCobroVenta[]).map(value => ({ value, label: VENTAS_COBRO_UI.FORMS[value] }));
  readonly state = signal<CobrosVenta | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly noShift = signal(false);
  readonly notice = signal<string | null>(null);
  readonly sending = signal(false);
  readonly charging = signal(false);
  readonly refunding = signal<(CobroVenta & { formLabel: string }) | null>(null);
  readonly form = signal<FormaCobroVenta>('EFECTIVO');
  readonly amount = signal<number | null>(null);
  readonly token = signal('');
  readonly reference = signal('');
  readonly reason = signal('');
  private request?: Subscription;
  private key = '';
  private keyBody = '';

  readonly canCharge = computed(() => (this.state()?.pendiente ?? 0) > 0 && this.session.can('ventas.cobro.registrar'));
  readonly rows = computed(() => (this.state()?.cobros ?? []).map(payment => ({
    ...payment,
    date: longDateTime(payment.creadoEn),
    formLabel: VENTAS_COBRO_UI.FORMS[payment.forma],
    stateLabel: VENTAS_COBRO_UI.STATES[payment.estado],
    severity: VENTAS_COBRO_UI.SEVERITY[payment.estado],
    reference: payment.referenciaBancaria ?? (payment.turnoNumero ? VENTAS_COBRO_UI.SHIFT(payment.turnoNumero)
      : payment.intencionNumero ? VENTAS_COBRO_UI.INTENT(payment.intencionNumero) : ''),
    refundable: payment.estado === 'REGISTRADO' && (this.state()?.porReintegrar ?? 0) > 0,
  })));
  readonly chargeReady = computed(() => {
    const amount = this.amount() ?? 0;
    return !this.sending() && amount > 0 && amount <= (this.state()?.pendiente ?? 0)
      && (this.form() !== 'TARJETA' || !!this.token().trim());
  });

  constructor() {
    effect(() => {
      this.sale();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.request = this.caja.cobros(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: state => this.state.set(state),
      error: (err: UiError) => this.loadError.set(errorText(err, this.ui.LOAD_ERROR)),
    });
  }

  openCharge(): void {
    this.form.set('EFECTIVO');
    this.amount.set(this.state()?.pendiente ?? null);
    this.token.set('');
    this.reference.set('');
    this.clearDialogError();
    this.charging.set(true);
  }

  charge(): void {
    if (!this.chargeReady()) return;
    const form = this.form();
    const request = {
      forma: form,
      importe: this.amount()!,
      ...(form === 'TARJETA' ? { token: this.token().trim() } : {}),
      ...(form === 'TRANSFERENCIA' || form === 'CHEQUE' ? { referencia: this.reference().trim() || undefined } : {}),
    };
    const body = JSON.stringify(request);
    if (body !== this.keyBody) { this.keyBody = body; this.key = crypto.randomUUID(); }
    this.send(this.caja.cobrar(this.sale().id, request, this.key), result => {
      this.charging.set(false);
      this.keyBody = '';
      const pending = result.cobros.some(c => c.estado === 'PENDIENTE');
      this.notice.set(pending ? (form === 'TARJETA' ? this.ui.CARD_PENDING : this.ui.PENDING_NOTICE) : this.ui.DONE);
    });
  }

  openRefund(payment: CobroVenta & { formLabel: string }): void {
    this.reason.set('');
    this.clearDialogError();
    this.refunding.set(payment);
  }

  refund(): void {
    const payment = this.refunding();
    if (!payment || !this.reason().trim()) return;
    this.send(this.caja.reintegrarCobro(this.sale().id, payment.id, this.reason().trim()), () => {
      this.refunding.set(null);
      this.notice.set(this.ui.REFUNDED);
    });
  }

  private send(request: Observable<CobrosVenta>, done: (result: CobrosVenta) => void): void {
    this.sending.set(true);
    this.clearDialogError();
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.sending.set(false);
        this.state.set(result);
        done(result);
        this.charged.emit();
      },
      error: (err: UiError) => {
        this.sending.set(false);
        this.dialogError.set(errorText(err, this.ui.ERROR));
        this.noShift.set(err.status === 409 && serverDetail(err).startsWith('Caja'));
        this.load();
      },
    });
  }

  private clearDialogError(): void {
    this.dialogError.set(null);
    this.noShift.set(false);
  }
}
