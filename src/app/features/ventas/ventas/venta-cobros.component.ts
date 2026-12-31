import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
import { FORM_UI } from '@core/constants/form.constants';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { command } from '@shared/utils/resource';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, errorText, longDateTime, serverDetail } from './venta-utils';

@Component({
  selector: 'app-venta-cobros',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule,
    SelectModule, TableModule, TagModule, TextareaModule, RequiereDirective, FormFieldComponent, RouterLink],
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
          @if (paying.error()) {
            <p-message severity="error" [text]="paying.error()!" role="alert" />
            @if (noShift()) { <small class="muted">{{ ui.OPEN_SHIFT }} <a *appRequiere="'tesoreria.turno.operar'" class="link" routerLink="/cajas/mi-turno">{{ ui.GO_SHIFT }}</a></small> }
          }
          @if (check(); as status) { <p-message severity="info" [text]="status" role="status" /> }
          <app-form-field [label]="ui.FORM" for="co-forma" [error]="paying.of('forma')">
            <p-select inputId="co-forma" [options]="forms" optionLabel="label" optionValue="value" appendTo="body" [ngModel]="form()"
              (ngModelChange)="form.set($event)" />
          </app-form-field>
          <app-form-field [label]="ui.AMOUNT" for="co-importe" [error]="amountError()">
            <p-inputNumber inputId="co-importe" mode="currency" currency="USD" locale="en-US" [min]="0" [max]="state()?.pendiente ?? 0"
              [ngModel]="amount()" (ngModelChange)="amount.set($event)" />
          </app-form-field>
          @if (form() === 'TARJETA') {
            <app-form-field [label]="ui.TOKEN" for="co-token" [error]="tokenError()" [hint]="ui.TOKEN_HINT">
              <input pInputText id="co-token" maxlength="120" autocomplete="off" [ngModel]="token()" (ngModelChange)="token.set($event)" />
            </app-form-field>
          }
          @if (form() === 'TRANSFERENCIA' || form() === 'CHEQUE') {
            <app-form-field [label]="ui.REFERENCE" for="co-ref" [error]="paying.of('referencia')" [hint]="ui.REFERENCE_HINT">
              <input pInputText id="co-ref" maxlength="50" autocomplete="off" [ngModel]="reference()" (ngModelChange)="reference.set($event)" />
            </app-form-field>
          }
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="charging.set(false)" />
          <p-button type="button" [label]="ui.SEND" [loading]="paying.busy() || verifying()" (onClick)="charge()" />
        </ng-template>
      </p-dialog>
    }

    @if (refunding(); as payment) {
      <p-dialog [header]="ui.REFUND_TITLE" [visible]="true" (visibleChange)="refunding.set(null)" [modal]="true" styleClass="dialog-sm">
        <div class="stack">
          <p class="muted">{{ ui.REFUND_HINT }}</p>
          <p>{{ payment.formLabel }} · {{ payment.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</p>
          @if (refunds.error()) {
            <p-message severity="error" [text]="refunds.error()!" role="alert" />
            @if (noShift()) { <small class="muted">{{ ui.OPEN_SHIFT }} <a *appRequiere="'tesoreria.turno.operar'" class="link" routerLink="/cajas/mi-turno">{{ ui.GO_SHIFT }}</a></small> }
          }
          <app-form-field [label]="ui.REASON" for="co-motivo" [error]="reasonError()">
            <textarea pTextarea id="co-motivo" rows="2" maxlength="250" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
          </app-form-field>
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="refunding.set(null)" />
          <p-button type="button" [label]="ui.REFUND" [loading]="refunds.busy()" (onClick)="refund()" />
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
    .link { color: var(--p-primary-color); }
    .muted { color: var(--p-text-muted-color); margin: 0; }
  `,
})
export class VentaCobrosComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly caja = inject(VentaCajaService);
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);

  readonly sale = input.required<Venta>();
  readonly charged = output<void>();

  readonly ui = VENTAS_COBRO_UI;
  readonly forms = (Object.keys(VENTAS_COBRO_UI.FORMS) as FormaCobroVenta[]).map(value => ({ value, label: VENTAS_COBRO_UI.FORMS[value] }));
  readonly state = signal<CobrosVenta | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly noShift = signal(false);
  /** What is known about a charge whose answer was lost; nothing can be sent while it is being read. */
  readonly check = signal<string | null>(null);
  readonly verifying = signal(false);
  readonly notice = signal<string | null>(null);
  readonly paying = command(['forma', 'importe', 'token', 'referencia']);
  readonly refunds = command(['motivo']);
  private readonly tried = signal(false);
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
    return !this.paying.busy() && amount > 0 && amount <= (this.state()?.pendiente ?? 0)
      && (this.form() !== 'TARJETA' || !!this.token().trim());
  });

  readonly amountError = computed(() => {
    const amount = this.amount() ?? 0;
    if (this.tried() && !(amount > 0 && amount <= (this.state()?.pendiente ?? 0))) return FORM_UI.ERRORS.INVALID;
    return this.paying.of('importe');
  });
  readonly tokenError = computed(() => this.tried() && !this.token().trim() ? FORM_UI.ERRORS.REQUIRED : this.paying.of('token'));
  readonly reasonError = computed(() => this.tried() && !this.reason().trim() ? FORM_UI.ERRORS.REQUIRED : this.refunds.of('motivo'));

  constructor() {
    effect(() => {
      this.form();
      this.amount();
      this.token();
      this.reference();
      this.reason();
      untracked(() => {
        this.paying.reset();
        this.refunds.reset();
        this.noShift.set(false);
        this.check.set(null);
      });
    });
    effect(() => {
      this.sale();
      untracked(() => this.load());
    });
  }

  load(loaded?: (state: CobrosVenta) => void): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.request = this.caja.cobros(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: state => {
        this.state.set(state);
        this.verifying.set(false);
        loaded?.(state);
      },
      error: (err: UiError) => {
        this.verifying.set(false);
        this.check.set(null);
        this.loadError.set(errorText(err, this.ui.LOAD_ERROR));
      },
    });
  }

  openCharge(): void {
    this.form.set('EFECTIVO');
    this.amount.set(this.state()?.pendiente ?? null);
    this.token.set('');
    this.reference.set('');
    this.reset();
    this.charging.set(true);
  }

  charge(): void {
    if (this.paying.busy() || this.verifying()) return;
    if (!this.chargeReady()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    const form = this.form();
    const request = {
      forma: form,
      importe: this.amount()!,
      ...(form === 'TARJETA' ? { token: this.token().trim() } : {}),
      ...(form === 'TRANSFERENCIA' || form === 'CHEQUE' ? { referencia: this.reference().trim() || undefined } : {}),
    };
    const body = JSON.stringify(request);
    if (body !== this.keyBody) { this.keyBody = body; this.key = crypto.randomUUID(); }
    this.check.set(null);
    const before = new Set(this.state()?.cobros.map(c => c.id));
    this.send(this.paying, this.caja.cobrar(this.sale().id, request, this.key), result => {
      this.finish(result.cobros.some(c => c.estado === 'PENDIENTE'), form);
    }, () => this.verify(before, form));
  }

  // The charge may exist even though its answer was lost, so it is read again before offering anything.
  private verify(before: ReadonlySet<number>, form: FormaCobroVenta): void {
    this.verifying.set(true);
    this.check.set(this.ui.VERIFYING);
    this.load(state => {
      const made = state.cobros.find(c => !before.has(c.id));
      if (!made || made.estado === 'RECHAZADO') {
        this.check.set(made ? made.error : this.ui.NOT_REGISTERED);
        return;
      }
      this.check.set(null);
      this.finish(made.estado === 'PENDIENTE', form);
      this.charged.emit();
    });
  }

  private finish(pending: boolean, form: FormaCobroVenta): void {
    this.charging.set(false);
    this.keyBody = '';
    this.notice.set(pending ? (form === 'TARJETA' ? this.ui.CARD_PENDING : this.ui.PENDING_NOTICE) : this.ui.DONE);
  }

  openRefund(payment: CobroVenta & { formLabel: string }): void {
    this.reason.set('');
    this.reset();
    this.refunding.set(payment);
  }

  refund(): void {
    const payment = this.refunding();
    if (!payment) return;
    if (!this.reason().trim()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    this.send(this.refunds, this.caja.reintegrarCobro(this.sale().id, payment.id, this.reason().trim()), () => {
      this.refunding.set(null);
      this.notice.set(this.ui.REFUNDED);
    });
  }

  private send(
    action: ReturnType<typeof command>, request: Observable<CobrosVenta>, done: (result: CobrosVenta) => void, lost?: () => void,
  ): void {
    this.noShift.set(false);
    action.run(request, result => {
      this.state.set(result);
      done(result);
      this.charged.emit();
    }, (reason: unknown) => {
      const err = reason as UiError;
      this.noShift.set(err.status === 409 && serverDetail(err).startsWith('Caja'));
      if (lost && [0, 502, 503, 504].includes(err.status)) lost();
      else this.load();
    });
  }

  private reset(): void {
    this.tried.set(false);
    this.noShift.set(false);
    this.check.set(null);
    this.paying.reset();
    this.refunds.reset();
  }
}
