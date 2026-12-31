import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { CUENTAS_UI } from '@core/constants';
import { CuentaResumen, EstadoCuenta, FiltroCuentas, SaldosPorProveedor, TramoAntiguedad } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';

type Vista = (typeof CUENTAS_UI.VIEWS)[number]['value'];
type Alcance = (typeof CUENTAS_UI.SCOPES)[number]['value'];

@Component({
  selector: 'app-cuentas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, SelectModule,
    SelectButtonModule, TableModule, TagModule],
  templateUrl: './cuentas-page.component.html',
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .doc { overflow-wrap: anywhere; }
    .late { color: var(--danger-text); display: block; font-size: 0.85rem; }
    .reason { color: var(--p-text-muted-color); display: block; font-size: 0.85rem; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    .totals { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); margin: 0 0 1rem; }
    .totals dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .totals dd { margin: 0; font-weight: 600; }
  `,
})
export class CuentasPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly ui = CUENTAS_UI;
  readonly size = 20;
  readonly buckets = Object.keys(CUENTAS_UI.AGING) as TramoAntiguedad[];
  readonly view = new FormControl<Vista>('documentos', { nonNullable: true });
  readonly scope = new FormControl<Alcance>('saldo', { nonNullable: true });
  readonly search = new FormControl('', { nonNullable: true });
  readonly supplier = signal<{ id: number; label: string } | null>(null);
  readonly current = signal<Vista>('documentos');
  readonly rows = signal<CuentaResumen[]>([]);
  readonly balances = signal<SaldosPorProveedor | null>(null);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.view.valueChanges.pipe(takeUntilDestroyed()).subscribe(view => this.show(view));
    this.scope.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.restart());
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.restart());
    this.load();
  }

  state(value: unknown): EstadoCuenta { return value as EstadoCuenta; }

  show(view: Vista): void {
    this.current.set(view);
    this.load();
  }

  onlySupplier(row: { proveedorId: number; codigo: string; nombre: string }): void {
    this.supplier.set({ id: row.proveedorId, label: `${row.codigo} · ${row.nombre}` });
    this.view.setValue('documentos', { emitEvent: false });
    this.current.set('documentos');
    this.restart();
  }

  clearSupplier(): void {
    this.supplier.set(null);
    this.restart();
  }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  filter(): FiltroCuentas {
    const scope = this.scope.value;
    return {
      conSaldo: scope === 'saldo' || undefined,
      vencidos: scope === 'vencidas' || undefined,
      estado: scope === 'bloqueadas' ? 'BLOQUEADO' : undefined,
      proveedorId: this.supplier()?.id,
      texto: this.search.value.trim() || undefined,
    };
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    const failed = () => {
      this.error.set(this.ui.LOAD_ERROR);
      this.loading.set(false);
    };
    if (this.current() === 'proveedores') {
      this.request = this.api.saldos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: balances => {
          this.balances.set(balances);
          this.loading.set(false);
        },
        error: failed,
      });
      return;
    }
    this.request = this.api.listar(this.filter(), this.first() / this.size, this.size)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.rows.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: failed,
      });
  }

  private restart(): void {
    this.first.set(0);
    this.load();
  }
}
