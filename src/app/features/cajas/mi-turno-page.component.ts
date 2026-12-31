import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { catchError, map, of, throwError } from 'rxjs';
import { CAJAS_UI } from '@core/constants';
import { Turno } from '@core/models';
import { CajaService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';

type Action = 'open' | 'entry' | 'withdraw' | 'deposit' | 'count';

export const DENOMINATIONS = [100, 50, 20, 10, 5, 1, 0.25, 0.1, 0.05, 0.01] as const;

@Component({
  selector: 'app-mi-turno-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ButtonModule, MessageModule, ProgressSpinnerModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent,
    RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header"><div><h1>{{ ui.SHIFT.TITLE }}</h1><p>{{ ui.SHIFT.SUBTITLE }}</p></div></div>
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (!resource.hasValue()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (shift(); as t) {
      <div class="surface-panel">
        <h2>{{ t.numero }} · {{ t.puntoVentaCodigo }} · {{ t.puntoVentaNombre }}
          <p-tag [value]="ui.SHIFTS.STATES[t.estado]" [severity]="t.estado === 'ABIERTO' ? 'success' : 'warn'" />
        </h2>
        <dl class="facts">
          <div><dt>{{ ui.SHIFT.FUND }}</dt><dd>{{ t.fondoInicial | usd }}</dd></div>
          <div><dt>{{ ui.SHIFT.OPENED_AT }}</dt><dd>{{ time(t.abiertoEn) }}</dd></div>
        </dl>
        @if (t.estado === 'ABIERTO') {
          <div class="actions">
            <p-button [label]="ui.SHIFT.ENTRY" icon="pi pi-plus" (onClick)="open('entry')" />
            <p-button appRequiereDeshabilitar="tesoreria.efectivo.retirar" [label]="ui.SHIFT.WITHDRAW" icon="pi pi-arrow-up"
              severity="secondary" [outlined]="true" (onClick)="open('withdraw')" />
            <p-button appRequiereDeshabilitar="tesoreria.efectivo.retirar" [label]="ui.SHIFT.DEPOSIT" icon="pi pi-building-columns"
              severity="secondary" [outlined]="true" (onClick)="open('deposit')" />
            <p-button [label]="ui.SHIFT.COUNT" icon="pi pi-calculator" severity="secondary" (onClick)="open('count')" />
          </div>
        } @else {
          <p-message severity="warn" [text]="ui.SHIFT.PENDING" />
        }
      </div>
    } @else {
      <div class="surface-panel">
        <p>{{ ui.SHIFT.NONE }}</p>
        <p-button [label]="ui.SHIFT.OPEN" icon="pi pi-lock-open" (onClick)="open('open')" />
      </div>
    }
    <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="action() === 'entry' ? ui.PETTY.SAVE : label()" [fields]="fields()"
      [help]="action() === 'count' ? ui.SHIFT.COUNT_HELP : ''" [busy]="command.busy()" [failure]="command.failure()" [error]="funds.error()"
      (confirmed)="confirm($event)" />
  `,
})
export class MiTurnoPageComponent {
  private readonly api = inject(CajaService);
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = CAJAS_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly action = signal<Action>('open');
  // Cajas answers 404 when the person has no open shift.
  readonly resource = rxResource({
    stream: () => this.api.miTurno().pipe(
      map(turno => ({ turno: turno as Turno | null })),
      catchError((error: { status?: number }) => error.status === 404 ? of({ turno: null }) : throwError(() => error))),
  });
  readonly shift = computed(() => this.resource.hasValue() ? this.resource.value().turno : null);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly label = computed(() => ({ open: this.ui.SHIFT.OPEN, entry: this.ui.SHIFT.ENTRY, withdraw: this.ui.SHIFT.WITHDRAW,
    deposit: this.ui.SHIFT.DEPOSIT, count: this.ui.SHIFT.COUNT })[this.action()]);
  readonly fields = computed<DataField[]>(() => {
    const ui = this.ui.SHIFT;
    const accounts = (type: 'BANCO' | 'CAJA_GENERAL') => this.funds.accounts().filter(a => a.activa && a.tipo === type)
      .map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` }));
    const amount: DataField = { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01 };
    const concept: DataField = { key: 'concepto', label: this.ui.CONCEPT, type: 'text', required: true, maxLength: 250 };
    switch (this.action()) {
      case 'open': return [
        { key: 'puntoVentaId', label: ui.REGISTER, type: 'select', required: true, options: this.funds.registers() },
        { key: 'fondoInicial', label: ui.FUND, type: 'money', required: true, min: 0 },
        { key: 'cuentaCajaId', label: ui.CASH_ACCOUNT, type: 'select', options: accounts('CAJA_GENERAL') },
      ];
      case 'entry': return [
        { key: 'tipo', label: this.ui.CONCEPT, type: 'select', required: true, value: 'VENTA_CONTADO',
          options: Object.entries(ui.ENTRY_TYPES).map(([value, label]) => ({ value, label })) },
        { key: 'medio', label: ui.METHOD, type: 'select', required: true, value: 'EFECTIVO',
          options: Object.entries(ui.METHODS).map(([value, label]) => ({ value, label })) },
        amount, concept, { key: 'documento', label: ui.DOCUMENT, type: 'text', maxLength: 60 },
      ];
      case 'withdraw': return [
        { key: 'cuentaCajaId', label: ui.CASH_TARGET, type: 'select', required: true, options: accounts('CAJA_GENERAL') }, amount, concept];
      case 'deposit': return [
        { key: 'cuentaBancoId', label: ui.BANK_TARGET, type: 'select', required: true, options: accounts('BANCO') }, amount,
        { key: 'referencia', label: ui.REFERENCE, type: 'text', maxLength: 60 }, concept];
      default: return DENOMINATIONS.map((value, i) => ({ key: `d${i}`, label: ui.DENOMINATION(value.toFixed(2)),
        type: 'integer' as const, min: 0 }));
    }
  });

  time(value: string): string {
    return new Date(value).toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' });
  }

  open(action: Action): void {
    this.action.set(action);
    this.command.clear();
    if (action === 'open') this.funds.loadRegisters();
    if (action === 'open' || action === 'withdraw' || action === 'deposit') this.funds.loadAccounts();
    this.visible.set(true);
  }

  confirm(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.resource.reload();
    };
    const t = this.shift();
    const key = this.submission.keyFor([this.action(), values]);
    switch (this.action()) {
      case 'open':
        this.command.run(this.api.abrir({ puntoVentaId: values['puntoVentaId'] as number,
          fondoInicial: values['fondoInicial'] as number, cuentaCajaId: (values['cuentaCajaId'] as number | null) ?? null }, key),
          this.ui.DONE, done);
        break;
      case 'entry': this.command.run(this.api.entrada(t!.id, values, key), this.ui.DONE, done); break;
      case 'withdraw': this.command.run(this.api.retiro(t!.id, values, key), this.ui.DONE, done); break;
      case 'deposit': this.command.run(this.api.deposito(t!.id, values, key), this.ui.DONE, done); break;
      default: {
        const counted = DENOMINATIONS.map((valor, i) => ({ valor, cantidad: (values[`d${i}`] as number | null) ?? 0 }))
          .filter(d => d.cantidad > 0);
        this.command.run(this.api.arquear(t!.id, t!.version, counted), this.ui.DONE, done);
      }
    }
  }
}
