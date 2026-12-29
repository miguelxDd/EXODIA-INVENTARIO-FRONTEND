import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { PAGOS_UI } from '@core/constants';
import { Pago } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../../compras/ordenes/orden-utils';

@Component({
  selector: 'app-pago-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule,
    ToastModule, MotivoDialogComponent, UsuarioNombreComponent, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.DETAIL_TITLE(payment()?.numero ?? '') }}
          @if (payment(); as p) { <p-tag [value]="ui.STATES[p.estado]" [severity]="ui.SEVERITY[p.estado]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/pagos" />
    </div>

    @if (error()) {
      <div role="alert"><p-message severity="error" [text]="error()!" />
        <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    }

    @if (loading() && !payment()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (payment(); as p) {
      @if (p.estado === 'APLICADO') {
        <p-button appRequiereDeshabilitar="finanzas.pago.revertir" [label]="ui.REVERSE" icon="pi pi-undo" severity="danger"
          [outlined]="true" (onClick)="reverseVisible.set(true)" />
      }
      <dl class="facts">
        <div><dt>{{ ui.SUPPLIER }}</dt><dd><a [routerLink]="['/finanzas/proveedores', p.proveedorId]">
          {{ p.proveedorCodigo }} · {{ p.proveedorNombre }}</a></dd></div>
        <div><dt>{{ ui.DATE }}</dt><dd>{{ p.fecha | isoDate }}</dd></div>
        <div><dt>{{ ui.METHOD }}</dt><dd>{{ ui.METHOD_LABELS[p.formaPago] }}</dd></div>
        @if (p.referenciaBancaria) { <div><dt>{{ ui.REFERENCE }}</dt><dd>{{ p.referenciaBancaria }}</dd></div> }
        <div><dt>{{ ui.AMOUNT }}</dt><dd><strong>{{ p.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
        @if (p.creadoPor) { <div><dt>{{ ui.CREATED_BY }}</dt><dd><app-usuario-nombre [id]="p.creadoPor" /></dd></div> }
        @if (p.comentario) { <div><dt>{{ ui.COMMENT }}</dt><dd>{{ p.comentario }}</dd></div> }
        @if (p.revertidoPor) { <div><dt>{{ ui.REVERSED_BY }}</dt><dd><app-usuario-nombre [id]="p.revertidoPor" /></dd></div> }
        @if (p.motivoReverso) { <div><dt>{{ ui.REVERSE_REASON }}</dt><dd>{{ p.motivoReverso }}</dd></div> }
      </dl>

      <section aria-labelledby="pago-aplicado">
        <h2 id="pago-aplicado">{{ ui.APPLICATIONS }}</h2>
        <p-table [value]="p.aplicaciones" styleClass="p-datatable-sm">
          <ng-template #header>
            <tr><th>{{ ui.INVOICE }}</th><th>{{ ui.DOCUMENT }}</th><th class="num">{{ ui.AMOUNT }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/cuentas-por-pagar', row.documentoId]">{{ row.referencia }}</a></td>
              <td>{{ row.numeroDocumento }}</td>
              <td class="num">{{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
            </tr>
          </ng-template>
        </p-table>
      </section>

      <app-motivo-dialog [(visible)]="reverseVisible" [heading]="ui.REVERSE_TITLE(p.numero)" [help]="ui.REVERSE_MESSAGE"
        [confirmLabel]="ui.REVERSE" [busy]="acting()" (confirmed)="reverse($event)" />
    }
  `,
  styles: `
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 1rem 0; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; overflow-wrap: anywhere; }
    .num { text-align: right; white-space: nowrap; }
  `,
})
export class PagoDetailPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = PAGOS_UI;
  readonly payment = signal<Pago | null>(null);
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly reverseVisible = signal(false);
  readonly error = signal<string | null>(null);

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.pago(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: payment => {
        this.payment.set(payment);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  reverse(motivo: string): void {
    this.acting.set(true);
    this.api.revertir(this.id, this.payment()!.version, motivo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: payment => {
        this.payment.set(payment);
        this.acting.set(false);
        this.reverseVisible.set(false);
        this.toast.add({ severity: 'success', summary: this.ui.REVERSED });
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.reverseVisible.set(false);
        this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
      },
    });
  }
}
