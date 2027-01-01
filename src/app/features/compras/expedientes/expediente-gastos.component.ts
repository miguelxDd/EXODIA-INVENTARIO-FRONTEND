import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable } from 'rxjs';
import { COMPRAS_UI, EXPEDIENTE_UI } from '@core/constants';
import { Expediente, GastoImportacion } from '@core/models';
import { ExpedienteImportacionService, SessionService } from '@core/services';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, failureText } from '../ordenes/orden-utils';
import { GastoDialogComponent } from './gasto-dialog.component';

@Component({
  selector: 'app-expediente-gastos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [CurrencyPipe, IsoDatePipe, ButtonModule, ConfirmDialogModule, MessageModule, TableModule, TagModule,
    MotivoDialogComponent, GastoDialogComponent],
  template: `
    <p-confirmDialog key="gastos" />
    <header>
      <h2>{{ e.TITLE }}</h2>
      @if (editable() && canRegister) { <p-button [label]="e.NEW" icon="pi pi-plus" size="small" (onClick)="registering.set(true)" /> }
      @if (editable() && canSettle) {
        <p-button [label]="e.SETTLE" icon="pi pi-calculator" size="small" severity="secondary" [loading]="acting()" (onClick)="settle()" />
      }
    </header>
    @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
    @if (file().gastos.length) {
      <p-table [value]="file().gastos" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ e.NUMBER }}</th><th>{{ e.TYPE }}</th><th>{{ e.SUPPLIER }}</th><th>{{ e.DOCUMENT }}</th>
            <th class="num">{{ e.AMOUNT }}</th><th class="num">{{ e.VAT }}</th><th class="num">{{ e.TOTAL }}</th>
            <th>{{ e.STATE }}</th><th></th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.numero }}</td>
            <td>{{ typeLabel(row) }}<small>{{ baseLabel(row) }}</small></td>
            <td>{{ row.proveedorNombre }}</td>
            <td>{{ classLabel(row) }} {{ row.numeroDocumento }}<small>{{ row.fecha | isoDate }}</small>
              @if (row.baseIva !== null) { <small>{{ e.VAT_BASE }}: {{ row.baseIva | currency: 'USD' }}</small> }</td>
            <td class="num">{{ row.importe | currency: 'USD' }}</td>
            <td class="num">{{ row.iva | currency: 'USD' }}</td>
            <td class="num">{{ row.total | currency: 'USD' }}</td>
            <td>
              <p-tag [value]="stateLabel(row)" [severity]="severity(row)" />
              @if (row.cuentaPorPagar) {
                <small>{{ e.PAYABLE }}: {{ sync(row.cuentaPorPagar.estado) }}</small>
                @if (row.cuentaPorPagar.error) { <small class="field-error">{{ row.cuentaPorPagar.error }}</small> }
              }
              @for (sent of row.envios; track sent.referencia) {
                <small>{{ orderNumber(sent.ordenId) }}: {{ sent.importe | currency: 'USD' }} · {{ sync(sent.estado) }}</small>
                @if (sent.error) { <small class="field-error">{{ sent.error }}</small> }
              }
              @if (row.constancia) { <small>{{ row.constancia }}</small> }
              @if (row.motivoAnulacion) { <small>{{ row.motivoAnulacion }}</small> }
            </td>
            <td class="buttons">
              @if (editable() && row.estado === 'REGISTRADO' && canApprove) {
                @if (row.puedeAprobar) {
                  <p-button [label]="e.APPROVE" size="small" [ariaLabel]="e.APPROVE_ARIA(row.numero)" [loading]="acting()"
                    (onClick)="approve(row)" />
                } @else { <small>{{ e.SECOND_PERSON }}</small> }
              }
              @if (editable() && row.estado !== 'ANULADO' && canRegister) {
                <p-button [label]="ui.VOID" size="small" severity="secondary" [outlined]="true" [ariaLabel]="e.VOID_ARIA(row.numero)"
                  (onClick)="openVoid(row)" />
              }
            </td>
          </tr>
        </ng-template>
      </p-table>
    } @else {
      <p class="muted">{{ e.EMPTY }}</p>
    }
    @if (registering()) {
      <app-gasto-dialog [file]="file()" (visibleChange)="registering.set(false)" (saved)="registered($event)" />
    }
    @if (voiding(); as expense) {
      <app-motivo-dialog [visible]="true" (visibleChange)="voiding.set(null)" [heading]="e.VOID_ARIA(expense.numero)"
        [help]="e.VOID_HELP" [confirmLabel]="ui.VOID" [maxLength]="500" [busy]="acting()" [error]="voidError()"
        (confirmed)="voidExpense(expense, $event)" />
    }
  `,
  styles: `
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; }
    h2 { font-size: 1.15rem; margin: 0; flex: 1; }
    small { display: block; color: var(--p-text-muted-color); }
    small.field-error { color: var(--p-red-500); }
    .num { text-align: right; white-space: nowrap; }
    .buttons { white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ExpedienteGastosComponent {
  private readonly api = inject(ExpedienteImportacionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);

  readonly file = input.required<Expediente>();
  readonly editable = input(false);
  readonly changed = output<{ file: Expediente; notice: string }>();

  readonly ui = EXPEDIENTE_UI;
  readonly e = EXPEDIENTE_UI.EXPENSES;
  readonly canRegister = this.session.can('compras.expediente.registrar_gasto');
  readonly canApprove = this.session.can('compras.expediente.aprobar_gasto');
  readonly canSettle = this.session.can('compras.expediente.liquidar');
  readonly registering = signal(false);
  readonly voiding = signal<GastoImportacion | null>(null);
  readonly voidError = signal('');
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);

  typeLabel(row: GastoImportacion): string { return this.e.TYPES[row.tipo]; }
  baseLabel(row: GastoImportacion): string { return row.capitalizable ? this.e.BASES[row.base] : ''; }
  classLabel(row: GastoImportacion): string { return this.e.CLASSES[row.claseDocumento]; }
  stateLabel(row: GastoImportacion): string { return this.e.STATES[row.estado]; }
  severity(row: GastoImportacion) { return this.e.SEVERITY[row.estado]; }
  sync(state: string): string { return this.e.SYNC[state] ?? state; }
  orderNumber(id: number): string { return this.file().ordenes.find(o => o.id === id)?.numero ?? ''; }

  registered(file: Expediente): void {
    this.registering.set(false);
    this.changed.emit({ file, notice: this.e.SAVED });
  }

  approve(row: GastoImportacion): void {
    this.ask(this.e.APPROVE, this.e.APPROVE_CONFIRM,
      () => this.run(this.api.aprobarGasto(this.file().id, row.id, row.version), this.e.APPROVED));
  }

  settle(): void {
    this.ask(this.e.SETTLE, this.e.SETTLE_CONFIRM, () => this.run(this.api.liquidar(this.file().id), this.e.SETTLED));
  }

  openVoid(row: GastoImportacion): void {
    this.voidError.set('');
    this.voiding.set(row);
  }

  voidExpense(row: GastoImportacion, reason: string): void {
    this.run(this.api.anularGasto(this.file().id, row.id, row.version, reason), this.e.VOIDED, message => this.voidError.set(message));
  }

  private ask(header: string, message: string, accept: () => void): void {
    this.confirm.confirm({
      key: 'gastos', header, message, acceptLabel: header, rejectLabel: COMPRAS_UI.COMMON.CANCEL, accept,
    });
  }

  private run(command: Observable<Expediente>, notice: string, fail = (message: string) => this.error.set(message)): void {
    if (this.acting()) return;
    this.acting.set(true);
    this.error.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: file => {
        this.acting.set(false);
        this.voiding.set(null);
        this.changed.emit({ file, notice });
      },
      error: (err: UiError) => {
        this.acting.set(false);
        fail(failureText(err, this.ui.SAVE_ERROR));
      },
    });
  }
}
