import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';
import { VENTAS_NOTAS_UI } from '@core/constants';
import { CargoNotaDebito, CuentaOrigenDinero, FormaCobroVenta, NotaAjusteVenta, Venta } from '@core/models';
import { ScopeOptionsService, SessionService, VentaCajaService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { registerOptions } from './registers';
import { FORM_UI } from '@core/constants/form.constants';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { command } from '@shared/utils/resource';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, errorText } from './venta-utils';

interface ChargeLine { descripcion: string; cantidad: number | null; precioUnitario: number | null }

const emptyLine = (): ChargeLine => ({ descripcion: '', cantidad: 1, precioUnitario: null });

@Component({
  selector: 'app-venta-notas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectButtonModule,
    SelectModule, TableModule, TagModule, TextareaModule, RequiereDirective, FormFieldComponent],
  template: `
    @if (loadError()) {
      <div class="row" role="alert">
        <p-message severity="warn" [text]="loadError()!" />
        <p-button type="button" [label]="retry" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    }
    @if (rows().length || canCharge()) {
      <section aria-labelledby="ve-det-notes" class="stack surface-panel">
        <h2 id="ve-det-notes">{{ ui.TITLE }}</h2>
        @if (notice()) { <p-message severity="info" [text]="notice()!" role="status" /> }
        @if (rows().length) {
          <p-table [value]="rows()" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr>
                <th>{{ ui.COLUMNS.NUMBER }}</th><th>{{ ui.COLUMNS.TYPE }}</th><th>{{ ui.COLUMNS.REASON }}</th>
                <th>{{ ui.COLUMNS.STATE }}</th><th class="num">{{ ui.COLUMNS.TOTAL }}</th><th></th>
              </tr>
            </ng-template>
            <ng-template #body let-note>
              <tr>
                <td>{{ note.numero }}@if (note.numeroControl) { <small class="block muted">{{ note.numeroControl }}</small> }</td>
                <td>{{ note.typeLabel }}</td>
                <td>{{ note.motivo }}</td>
                <td>
                  <p-tag [value]="note.stateLabel" [severity]="note.severity" />
                  @if (note.error) { <small class="block field-error">{{ note.error }}</small> }
                  @if (note.reintegrado) {
                    <small class="block muted">{{ ui.REFUND_DONE((note.reintegroImporte | currency: 'USD' : 'symbol' : '1.2-2') ?? '', note.reintegroReferencia) }}</small>
                  }
                </td>
                <td class="num">{{ note.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td>
                  @if (note.refundable) {
                    <p-button *appRequiere="'ventas.cobro.reintegrar'" [label]="ui.REFUND" size="small" severity="secondary"
                      [outlined]="true" (onClick)="openRefund(note)" />
                  }
                </td>
              </tr>
            </ng-template>
          </p-table>
        } @else if (!loadError()) { <p class="muted">{{ ui.EMPTY }}</p> }
        @if (canCharge()) {
          <div><p-button [label]="ui.CHARGE" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="openCharge()" /></div>
        }
      </section>
    }

    @if (charging()) {
      <p-dialog [header]="ui.CHARGE_TITLE(sale().numero)" [visible]="true" (visibleChange)="charging.set(false)" [modal]="true" styleClass="dialog-lg">
        <div class="stack">
          <p class="muted">{{ ui.CHARGE_HINT }}</p>
          @if (noteCharge.error()) { <p-message severity="error" [text]="noteCharge.error()!" role="alert" /> }
          @for (line of lines(); track $index; let i = $index) {
            <div class="charge">
              <app-form-field class="grow" [label]="ui.DESCRIPTION" [for]="'nd-desc-' + i" [error]="lineError(i, 'descripcion')">
                <input pInputText [id]="'nd-desc-' + i" maxlength="500" [ngModel]="line.descripcion" (ngModelChange)="set(i, { descripcion: $event })" />
              </app-form-field>
              <app-form-field [label]="ui.QUANTITY" [for]="'nd-cant-' + i" [error]="lineError(i, 'cantidad')">
                <p-inputNumber [inputId]="'nd-cant-' + i" [min]="0" [maxFractionDigits]="4" locale="en-US" [ngModel]="line.cantidad"
                  (ngModelChange)="set(i, { cantidad: $event })" />
              </app-form-field>
              <app-form-field [label]="ui.PRICE" [for]="'nd-precio-' + i" [error]="lineError(i, 'precioUnitario')">
                <p-inputNumber [inputId]="'nd-precio-' + i" [min]="0" mode="currency" currency="USD" locale="en-US" [maxFractionDigits]="6"
                  [minFractionDigits]="2" [ngModel]="line.precioUnitario" (ngModelChange)="set(i, { precioUnitario: $event })" />
              </app-form-field>
              @if (lines().length > 1) {
                <p-button type="button" icon="pi pi-trash" [text]="true" severity="danger" [ariaLabel]="ui.REMOVE_LINE" (onClick)="remove(i)" />
              }
            </div>
          }
          <div><p-button type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" [text]="true" (onClick)="add()" /></div>
          <app-form-field [label]="ui.REASON" for="nd-motivo" [error]="reasonError(noteCharge)">
            <textarea pTextarea id="nd-motivo" rows="2" maxlength="500" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
          </app-form-field>
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="charging.set(false)" />
          <p-button type="button" [label]="ui.SEND" icon="pi pi-send" [loading]="noteCharge.busy()" (onClick)="charge()" />
        </ng-template>
      </p-dialog>
    }

    @if (refunding(); as note) {
      <p-dialog [header]="ui.REFUND_TITLE(note.numero)" [visible]="true" (visibleChange)="refunding.set(null)" [modal]="true" styleClass="dialog-md">
        <div class="stack">
          <p class="muted">{{ ui.REFUND_HINT((refundAmount() | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}</p>
          @if (refunds.error()) { <p-message severity="error" [text]="refunds.error()!" role="alert" /> }
          <div class="form-field">
            <span id="nd-origen">{{ ui.SOURCE }}</span>
            <p-selectButton [options]="sources" [ngModel]="source()" (ngModelChange)="chooseSource($event)" [allowEmpty]="false"
              optionLabel="label" optionValue="value" ariaLabelledBy="nd-origen" />
          </div>
          @if (source() === 'CAJA') {
            <app-form-field [label]="ui.REGISTER" for="nd-caja" [error]="sourceError('puntoVentaId', register())">
              <p-select inputId="nd-caja" [options]="registers()" optionLabel="label" optionValue="id" [filter]="true" filterBy="label"
                appendTo="body" [ngModel]="register()" (ngModelChange)="register.set($event)" />
            </app-form-field>
          } @else {
            <app-form-field [label]="ui.FORM" for="nd-forma" [error]="refunds.of('formaPago')">
              <p-select inputId="nd-forma" [options]="forms" optionLabel="label" optionValue="value" appendTo="body"
                [ngModel]="form()" (ngModelChange)="form.set($event)" />
            </app-form-field>
            <app-form-field [label]="ui.ACCOUNT" for="nd-cuenta" [error]="sourceError('cuentaFinancieraId', account())">
              <p-select inputId="nd-cuenta" [options]="accounts()" optionLabel="label" optionValue="id" [filter]="true" filterBy="label"
                appendTo="body" [ngModel]="account()" (ngModelChange)="account.set($event)" />
              @if (accountsFailed() || accounts().length === 0) { <small class="muted" role="status">{{ ui.NO_ACCOUNTS }}</small> }
            </app-form-field>
          }
          <app-form-field [label]="ui.REASON" for="nd-rm" [error]="reasonError(refunds)">
            <textarea pTextarea id="nd-rm" rows="2" maxlength="200" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
          </app-form-field>
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="refunding.set(null)" />
          <p-button type="button" [label]="ui.REFUND_SEND" [loading]="refunds.busy()" (onClick)="refund()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    :host { display: block; }
    h2 { margin: 0; font-size: 1.15rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .charge { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; }
    .grow { flex: 1 1 14rem; }
    .num { text-align: right; white-space: nowrap; }
    .block { display: block; }
    .muted { color: var(--p-text-muted-color); margin: 0; }
  `,
})
export class VentaNotasComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly caja = inject(VentaCajaService);
  private readonly scope = inject(ScopeOptionsService);
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);

  readonly sale = input.required<Venta>();
  /** Money or notes changed, so the other panels of the sale are out of date. */
  readonly moved = output<void>();
  readonly ui = VENTAS_NOTAS_UI;
  readonly retry = 'Reintentar';
  readonly sources = [...VENTAS_NOTAS_UI.SOURCES];
  readonly forms = VENTAS_NOTAS_UI.FORMS.filter(f => f.value !== 'EFECTIVO');

  private readonly notes = signal<readonly NotaAjusteVenta[]>([]);
  private readonly porReintegrar = signal(0);
  readonly loadError = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly noteCharge = command(['motivo', 'lineas.*.descripcion', 'lineas.*.cantidad', 'lineas.*.precioUnitario']);
  readonly refunds = command(['motivo', 'formaPago', 'puntoVentaId', 'cuentaFinancieraId']);
  private readonly tried = signal(false);
  readonly charging = signal(false);
  readonly lines = signal<readonly ChargeLine[]>([emptyLine()]);
  readonly reason = signal('');
  readonly refunding = signal<NotaAjusteVenta | null>(null);
  readonly source = signal<'CAJA' | 'CUENTA'>('CAJA');
  readonly register = signal<number | null>(null);
  readonly form = signal<FormaCobroVenta>('TRANSFERENCIA');
  readonly account = signal<number | null>(null);
  readonly registers = signal<{ id: number; label: string }[]>([]);
  readonly accounts = signal<{ id: number; label: string }[]>([]);
  readonly accountsFailed = signal(false);
  private request?: Subscription;
  private key = '';
  private keyBody = '';

  readonly canCharge = computed(() => {
    const sale = this.sale();
    return this.session.can('ventas.fiscal.corregir') && sale.tipoDocumento === '03' && sale.estado === 'FACTURADA'
      && sale.estadoDte === 'TRANSMITIDO';
  });
  readonly refundAmount = computed(() => Math.min(this.porReintegrar(), this.refunding()?.total ?? 0));
  readonly rows = computed(() => this.notes().map(note => ({
    ...note,
    typeLabel: VENTAS_NOTAS_UI.TYPES[note.tipo],
    stateLabel: VENTAS_NOTAS_UI.STATES[note.estado],
    severity: VENTAS_NOTAS_UI.SEVERITY[note.estado],
    refundable: note.tipo === '05' && note.estado === 'EMITIDA' && !note.reintegrado && this.sale().condicion !== 'CREDITO' && this.porReintegrar() > 0,
  })));
  readonly chargeReady = computed(() => !this.noteCharge.busy() && !!this.reason().trim() && this.lines().every(l =>
    !!l.descripcion.trim() && (l.cantidad ?? 0) > 0 && (l.precioUnitario ?? 0) > 0));
  readonly refundReady = computed(() => !this.refunds.busy() && !!this.reason().trim()
    && (this.source() === 'CAJA' ? this.register() !== null : this.account() !== null));

  constructor() {
    effect(() => {
      this.lines();
      this.reason();
      this.source();
      this.register();
      this.account();
      this.form();
      untracked(() => {
        this.noteCharge.reset();
        this.refunds.reset();
      });
    });
    effect(() => {
      this.sale();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.request = this.caja.notas(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: notes => {
        this.notes.set(notes);
        this.loadBalance(notes);
      },
      error: (err: UiError) => this.loadError.set(errorText(err, this.ui.LOAD_ERROR)),
    });
  }

  openCharge(): void {
    this.lines.set([emptyLine()]);
    this.reason.set('');
    this.tried.set(false);
    this.noteCharge.reset();
    this.charging.set(true);
  }

  lineError(index: number, key: keyof ChargeLine): string | null {
    const value = this.lines()[index]?.[key];
    const empty = typeof value === 'string' ? !value.trim() : !((value ?? 0) > 0);
    return this.tried() && empty ? FORM_UI.ERRORS.REQUIRED : this.noteCharge.of(`lineas.${index}.${key}`);
  }

  reasonError(action: ReturnType<typeof command>): string | null {
    return this.tried() && !this.reason().trim() ? FORM_UI.ERRORS.REQUIRED : action.of('motivo');
  }

  sourceError(field: string, value: number | null): string | null {
    return this.tried() && value === null ? FORM_UI.ERRORS.REQUIRED : this.refunds.of(field);
  }

  add(): void { this.lines.update(lines => [...lines, emptyLine()]); }
  remove(index: number): void { this.lines.update(lines => lines.filter((_, i) => i !== index)); }
  set(index: number, change: Partial<ChargeLine>): void {
    this.lines.update(lines => lines.map((line, i) => i === index ? { ...line, ...change } : line));
  }

  charge(): void {
    if (this.noteCharge.busy()) return;
    if (!this.chargeReady()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    const lines: CargoNotaDebito[] = this.lines().map(l => ({
      descripcion: l.descripcion.trim(), cantidad: l.cantidad!, precioUnitario: l.precioUnitario!,
    }));
    const body = JSON.stringify([this.reason().trim(), lines]);
    if (body !== this.keyBody) { this.keyBody = body; this.key = crypto.randomUUID(); }
    this.noteCharge.run(this.caja.cargar(this.sale().id, this.reason().trim(), lines, this.key), note => {
      this.charging.set(false);
      this.keyBody = '';
      this.notice.set(note.estado === 'PENDIENTE' ? this.ui.CHARGE_PENDING : this.ui.CHARGED);
      this.load();
    }, () => this.load());
  }

  openRefund(note: NotaAjusteVenta): void {
    this.reason.set('');
    this.tried.set(false);
    this.refunds.reset();
    this.register.set(this.sale().puntoVenta?.id ?? null);
    this.account.set(null);
    this.refunding.set(note);
    this.chooseSource('CAJA');
    this.scope.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branches => this.registers.set(registerOptions(branches).filter(r => !r.disabled)),
      error: () => this.registers.set([]),
    });
  }

  chooseSource(source: 'CAJA' | 'CUENTA'): void {
    this.source.set(source);
    if (source !== 'CUENTA' || this.accounts().length) return;
    this.accountsFailed.set(false);
    this.caja.cuentasOrigen().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: accounts => this.accounts.set(accounts.map((a: CuentaOrigenDinero) => ({ id: a.id, label: `${a.codigo} · ${a.nombre}` }))),
      error: () => this.accountsFailed.set(true),
    });
  }

  refund(): void {
    const note = this.refunding();
    if (!note || this.refunds.busy()) return;
    if (!this.refundReady()) {
      this.tried.set(true);
      focusFirstError(this.injector);
      return;
    }
    const cash = this.source() === 'CAJA';
    this.refunds.run(this.caja.reintegrarNota(this.sale().id, note.id, {
      formaPago: cash ? 'EFECTIVO' : this.form(),
      ...(cash ? { puntoVentaId: this.register()! } : { cuentaFinancieraId: this.account()! }),
      motivo: this.reason().trim(),
    }), () => {
      this.refunding.set(null);
      this.notice.set(this.ui.REFUNDED);
      this.moved.emit();
      this.load();
    });
  }

  // Only a cash sale with accepted credit notes can have money to give back.
  private loadBalance(notes: readonly NotaAjusteVenta[]): void {
    const owes = this.sale().condicion !== 'CREDITO' && notes.some(n => n.tipo === '05' && n.estado === 'EMITIDA');
    if (!owes) { this.porReintegrar.set(0); return; }
    this.caja.cobros(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: state => this.porReintegrar.set(state.porReintegrar),
      error: () => this.porReintegrar.set(0),
    });
  }
}
