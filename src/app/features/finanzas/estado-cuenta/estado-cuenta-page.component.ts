import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { PAGOS_UI } from '@core/constants';
import { EstadoCuentaProveedor } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { NotasSaldoComponent } from './notas-saldo.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-estado-cuenta-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule,
    NotasSaldoComponent],
  template: `
    <div class="page-header">
      <div>
        @if (statement(); as s) {
          <h1>{{ ui.STATEMENT_TITLE(s.proveedorCodigo + ' · ' + s.proveedorNombre) }}</h1>
          <p>{{ ui.CURRENT_BALANCE }}: <strong>{{ s.saldo | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></p>
        }
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/cuentas-por-pagar" />
    </div>
    @if (error()) {
      <div role="alert"><p-message severity="error" [text]="ui.LOAD_ERROR" />
        <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else if (statement(); as s) {
      <p-table [value]="s.movimientos" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.DATE }}</th><th>{{ ui.MOVEMENT }}</th><th class="num">{{ ui.CHARGE }}</th><th class="num">{{ ui.PAYMENT }}</th>
            <th class="num">{{ ui.RUNNING }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.fecha | isoDate }}</td>
            <td>
              @if (row.tipo === 'NOTA_CREDITO') {
                {{ ui.KINDS.NOTA_CREDITO }} {{ row.numero }}
              } @else {
                <a [routerLink]="[row.tipo === 'PAGO' ? '/finanzas/pagos' : '/finanzas/cuentas-por-pagar', row.id]">
                  {{ row.tipo === 'PAGO' ? ui.KINDS.PAGO : ui.KINDS.DOCUMENTO }} {{ row.numero }}</a>
              }
            </td>
            <td class="num">{{ row.cargo === null || row.cargo === undefined ? '' : (row.cargo | currency: 'USD' : 'symbol' : '1.2-2') }}</td>
            <td class="num">{{ row.abono === null || row.abono === undefined ? '' : (row.abono | currency: 'USD' : 'symbol' : '1.2-2') }}</td>
            <td class="num">{{ row.saldo | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
          </tr>
        </ng-template>
      </p-table>
      <app-notas-saldo [supplierId]="supplierId" (applied)="load()" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
  styles: `.num { text-align: right; white-space: nowrap; }`,
})
export class EstadoCuentaPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly destroyRef = inject(DestroyRef);
  readonly supplierId = Number(inject(ActivatedRoute).snapshot.paramMap.get('proveedorId'));

  readonly ui = PAGOS_UI;
  readonly statement = signal<EstadoCuentaProveedor | null>(null);
  readonly error = signal(false);

  constructor() { this.load(); }

  load(): void {
    this.error.set(false);
    this.api.estadoCuenta(this.supplierId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: statement => this.statement.set(statement),
      error: () => this.error.set(true),
    });
  }
}
