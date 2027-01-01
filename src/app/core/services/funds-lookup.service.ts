import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { CuentaFinanciera, Opcion } from '@core/models';
import { moneyError } from '@core/utils/money-error';
import { EstructuraEmpresaService } from './estructura-empresa.service';
import { SessionService } from './session.service';
import { TesoreriaService } from './tesoreria.service';

const ACCOUNTS_ERROR = 'No se pudieron cargar las cuentas de Tesorería.';
const REGISTERS_ERROR = 'No se pudieron cargar las sucursales y cajas.';

/** Money accounts, branches and registers by name. Provide it in the component that uses it. */
@Injectable()
export class FundsLookup {
  private readonly treasury = inject(TesoreriaService);
  private readonly structure = inject(EstructuraEmpresaService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly accounts = signal<readonly CuentaFinanciera[]>([]);
  readonly registers = signal<readonly (Opcion & { sucursalId: number })[]>([]);
  readonly branches = signal<readonly Opcion[]>([]);
  readonly error = signal('');

  /** Active bank accounts and general cash boxes, the ones money can leave or enter. */
  readonly accountOptions = computed<Opcion[]>(() => this.accounts()
    .filter(a => a.activa && a.tipo !== 'ADQUIRENTE')
    .map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` })));

  loadAccounts(): void {
    if (!this.session.can('tesoreria.cuenta.consultar')) {
      this.loadAvailableAccounts();
      return;
    }
    this.treasury.cuentas().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: accounts => this.accounts.set(accounts),
      error: err => this.error.set(moneyError(err, ACCOUNTS_ERROR)),
    });
  }

  /** Only what can be picked in a shift or a collection: active accounts of the person's branches, without balance. */
  loadAvailableAccounts(): void {
    if (!this.session.canAny('tesoreria.turno.operar', 'tesoreria.efectivo.retirar', 'finanzas.cobro.registrar')) {
      this.error.set('Te falta el permiso para elegir cuentas de Tesorería.');
      return;
    }
    this.treasury.cuentasDisponibles().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: accounts => this.accounts.set(accounts.map(a => ({ ...a, activa: true }) as CuentaFinanciera)),
      error: err => this.error.set(moneyError(err, ACCOUNTS_ERROR)),
    });
  }

  loadRegisters(): void {
    this.structure.list(false).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branches => {
        this.branches.set(branches.map(b => ({ value: b.id, label: `${b.codigo} · ${b.nombre}` })));
        this.registers.set(branches.flatMap(b => (b.puntosVenta ?? []).filter(p => p.activo)
          .map(p => ({ value: p.id, sucursalId: b.id, label: `${p.codigo} · ${p.nombre} (${b.nombre})` }))));
      },
      error: err => this.error.set(moneyError(err, REGISTERS_ERROR)),
    });
  }

  accountName(id: number | null | undefined): string {
    const account = this.accounts().find(a => a.id === id);
    return account ? `${account.codigo} · ${account.nombre}` : '—';
  }

  registerName(id: number | null | undefined): string {
    return this.registers().find(r => r.value === id)?.label ?? '—';
  }

  branchName(id: number | null | undefined): string {
    return this.branches().find(b => b.value === id)?.label ?? '—';
  }
}
