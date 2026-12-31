import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { PRESUPUESTOS_UI } from '@core/constants/presupuestos.constants';
import { EjecucionPresupuesto, LineaEjecucion, VersionPresupuesto } from '@core/models/presupuestos.model';
import { MayorContable } from '@core/models/referencia-contable.model';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { ReferenciaContableService } from '@core/services/referencia-contable.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { mesesDe, periodoLabel } from '@core/utils/periodo';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { ReferenciasStore } from '@shared/referencias/referencias.store';

@Component({
  selector: 'app-ejecucion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReferenciasStore],
  imports: [CurrencyPipe, DecimalPipe, ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, ProgressSpinnerModule,
    SelectModule, SelectButtonModule, TableModule, LoadErrorComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ version() ? ui.TITLE(version()!.numero) : labels.EXECUTION }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button [label]="labels.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true"
        [routerLink]="['/presupuestos/versiones', id]" />
    </div>
    <div class="page-toolbar">
      <p-select [formControl]="period" [options]="periods()" optionLabel="label" optionValue="value" [showClear]="true"
        [placeholder]="ui.ALL" [ariaLabel]="ui.PERIOD" />
      <p-selectbutton [formControl]="mode" [options]="modes" optionLabel="label" optionValue="value" [allowEmpty]="false"
        [ariaLabel]="ui.MODE" />
    </div>
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <p-table [value]="lines()" styleClass="p-datatable-sm" [scrollable]="true" [paginator]="lines().length > 25" [rows]="25">
        <ng-template #header>
          <tr><th>{{ labels.ACCOUNT }}</th><th>{{ ui.PERIOD }}</th><th class="num">{{ ui.BUDGETED }}</th>
            <th class="num">{{ ui.COMMITTED }}</th><th class="num">{{ ui.CONSUMED }}</th><th class="num">{{ ui.EXECUTED }}</th>
            <th class="num">{{ ui.DEVIATION }}</th><th class="num">{{ ui.PERCENT }}</th><th></th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ refs.cuentaLabel(row.cuenta) }}
              @if (dimensions(row)) { <small>{{ dimensions(row) }}</small> }</td>
            <td>{{ month(row.periodo) }}</td>
            <td class="num">{{ row.presupuestado | currency: 'USD' }}</td>
            <td class="num">{{ row.comprometido | currency: 'USD' }}</td>
            <td class="num">{{ row.consumido | currency: 'USD' }}</td>
            <td class="num">{{ row.ejecutado | currency: 'USD' }}</td>
            <td class="num" [class.negative]="row.desviacion < 0">{{ row.desviacion | currency: 'USD' }}</td>
            <td class="num">{{ row.porcentaje === null ? '—' : (row.porcentaje | number: '1.0-1') + ' %' }}</td>
            <td>
              @if (canLedger()) {
                <p-button icon="pi pi-book" [text]="true" [ariaLabel]="ui.LEDGER_ARIA(row.cuenta, month(row.periodo))"
                  (onClick)="openLedger(row)" />
              }
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="9" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
    }

    <p-dialog [header]="ledgerTitle()" [visible]="ledgerRow() !== null" (visibleChange)="ledgerRow.set(null)" [modal]="true"
      styleClass="dialog-lg">
      <p>{{ ui.LEDGER_NOTE }}</p>
      @if (ledgerLoading()) {
        <div class="loading-center" role="status"><p-progressSpinner /></div>
      } @else if (ledgerError()) {
        <app-load-error [message]="ledgerError()!" (retry)="openLedger(ledgerRow()!)" />
      } @else if (ledger(); as book) {
        <p>{{ ui.OPENING }}: {{ book.saldoInicial | currency: 'USD' }} · {{ ui.CLOSING }}: {{ book.saldoFinal | currency: 'USD' }}</p>
        <p-table [value]="book.movimientos.contenido" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.ENTRY }}</th><th>{{ ui.DATE }}</th><th>{{ ui.CONCEPT }}</th>
            <th class="num">{{ ui.DEBIT }}</th><th class="num">{{ ui.CREDIT }}</th><th class="num">{{ ui.BALANCE }}</th></tr></ng-template>
          <ng-template #body let-m>
            <tr><td>{{ m.numero }}</td><td>{{ m.fechaContable }}</td><td>{{ m.concepto }}</td>
              <td class="num">{{ m.debe | currency: 'USD' }}</td><td class="num">{{ m.haber | currency: 'USD' }}</td>
              <td class="num">{{ m.saldo | currency: 'USD' }}</td></tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.LEDGER_EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </p-dialog>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .negative { color: var(--p-red-600); font-weight: 600; }
    small { display: block; color: var(--p-text-muted-color); }
  `,
})
export class EjecucionPageComponent {
  private readonly api = inject(PresupuestoService);
  private readonly accounting = inject(ReferenciaContableService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly refs = inject(ReferenciasStore);
  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly labels = PRESUPUESTOS_UI;
  readonly ui = PRESUPUESTOS_UI.EXEC;
  readonly modes = [...PRESUPUESTOS_UI.EXEC.MODES];
  readonly period = new FormControl<string | null>(null);
  readonly mode = new FormControl<'ejecucion' | 'desviaciones'>('ejecucion', { nonNullable: true });
  readonly version = signal<VersionPresupuesto | null>(null);
  readonly data = signal<EjecucionPresupuesto | null>(null);
  readonly lines = computed(() => this.data()?.lineas ?? []);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly periods = computed(() => {
    const year = this.version()?.ejercicio;
    return year ? mesesDe(year).map(value => ({ value, label: periodoLabel(value) })) : [];
  });
  readonly canLedger = computed(() => this.session.can('contabilidad.reporte.consultar'));
  readonly ledgerRow = signal<LineaEjecucion | null>(null);
  readonly ledger = signal<MayorContable | null>(null);
  readonly ledgerLoading = signal(false);
  readonly ledgerError = signal<string | null>(null);
  readonly ledgerTitle = computed(() => {
    const row = this.ledgerRow();
    return row ? this.ui.LEDGER_TITLE(this.refs.cuentaLabel(row.cuenta), periodoLabel(row.periodo)) : '';
  });

  constructor() {
    this.refs.load('cuentas', 'libros', 'centros', 'proyectos', 'sucursales');
    this.api.version(this.id).pipe(takeUntilDestroyed()).subscribe({
      next: version => this.version.set(version),
      error: (e: unknown) => this.error.set(gestionError(e, this.labels.LOAD_ERROR)),
    });
    this.period.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.mode.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.load());
    this.load();
  }

  month(periodo: string): string {
    return periodoLabel(periodo);
  }

  dimensions(row: LineaEjecucion): string {
    return [this.refs.centroLabel(row.centroCostoId), this.refs.proyectoLabel(row.proyectoId), this.refs.sucursalLabel(row.sucursalId)]
      .filter(Boolean).join(' · ');
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.ejecucion(this.id, this.mode.value, this.period.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => { this.data.set(data); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  openLedger(row: LineaEjecucion): void {
    this.ledgerRow.set(row);
    this.ledger.set(null);
    this.ledgerError.set(null);
    const book = this.refs.libros().find(l => l.principal);
    const account = this.refs.cuentas().find(c => c.codigo === row.cuenta);
    if (!book || !account) {
      this.ledgerError.set(this.ui.LEDGER_ERROR);
      return;
    }
    const [year, month] = row.periodo.split('-').map(Number);
    const last = new Date(year, month, 0).getDate();
    this.ledgerLoading.set(true);
    this.accounting.mayor(book.id, account.id, `${row.periodo}-01`, `${row.periodo}-${last}`)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ledger => { this.ledger.set(ledger); this.ledgerLoading.set(false); },
        error: (e: unknown) => { this.ledgerError.set(gestionError(e, this.ui.LEDGER_ERROR)); this.ledgerLoading.set(false); },
      });
  }
}
