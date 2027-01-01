import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ANTICIPOS_PAGO_UI, PAGOS_UI } from '@core/constants';
import { CuentaResumen, Pago } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../../compras/ordenes/orden-utils';

@Component({
  selector: 'app-pago-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ApprovalNoteComponent, CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule,
    ToastModule, MotivoDialogComponent, UsuarioNombreComponent, RequiereDeshabilitarDirective, RequiereDirective, DataDialogComponent],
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
      <div class="surface-panel">
      @if (p.estado === 'APLICADO') {
        <p-button appRequiereDeshabilitar="finanzas.pago.revertir" [label]="ui.REVERSE" icon="pi pi-undo" severity="danger"
          [outlined]="true" (onClick)="reverseVisible.set(true)" />
      }
      @if (p.estado === 'APLICADO' && (p.disponible ?? 0) > 0) {
        <p-button *appRequiere="'finanzas.pago.registrar'" [label]="advance.APPLY" icon="pi pi-check" (onClick)="openApply()" />
      }
      @if (command.error() && !applyVisible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
      <dl class="facts">
        <div><dt>{{ ui.SUPPLIER }}</dt><dd><a [routerLink]="['/finanzas/proveedores', p.proveedorId]">
          {{ p.proveedorCodigo }} · {{ p.proveedorNombre }}</a></dd></div>
        <div><dt>{{ ui.DATE }}</dt><dd>{{ p.fecha | isoDate }}</dd></div>
        <div><dt>{{ ui.METHOD }}</dt><dd>{{ ui.METHOD_LABELS[p.formaPago] }}</dd></div>
        @if (p.referenciaBancaria) { <div><dt>{{ ui.REFERENCE }}</dt><dd>{{ p.referenciaBancaria }}</dd></div> }
        <div><dt>{{ ui.AMOUNT }}</dt><dd><strong>{{ p.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></dd></div>
        @if (p.disponible) { <div><dt>{{ advance.AVAILABLE }}</dt><dd>{{ p.disponible | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
        @if (p.creadoPor) { <div><dt>{{ ui.CREATED_BY }}</dt><dd><app-usuario-nombre [id]="p.creadoPor" /></dd></div> }
        @if (p.comentario) { <div><dt>{{ ui.COMMENT }}</dt><dd>{{ p.comentario }}</dd></div> }
        @if (p.revertidoPor) { <div><dt>{{ ui.REVERSED_BY }}</dt><dd><app-usuario-nombre [id]="p.revertidoPor" /></dd></div> }
        @if (p.motivoReverso) { <div><dt>{{ ui.REVERSE_REASON }}</dt><dd>{{ p.motivoReverso }}</dd></div> }
      </dl>
      <app-approval-note [note]="p.notaAprobacion" />
      </div>

      <section class="surface-panel" aria-labelledby="pago-aplicado">
        <h2 id="pago-aplicado">{{ ui.APPLICATIONS }}</h2>
        <p-table [value]="p.aplicaciones" styleClass="p-datatable-sm">
          <ng-template #header>
            <tr><th>{{ ui.INVOICE }}</th><th>{{ ui.DOCUMENT }}</th><th class="num">{{ ui.AMOUNT }}</th><th></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/cuentas-por-pagar', row.documentoId]">{{ row.referencia }}</a></td>
              <td>{{ row.numeroDocumento }}</td>
              <td class="num">{{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">
                @if (row.revertida) { {{ advance.REVERTED }} }
                @else if (row.id && p.estado === 'APLICADO') {
                  <p-button *appRequiere="'finanzas.pago.revertir'" icon="pi pi-times" severity="danger" [text]="true"
                    [ariaLabel]="advance.UNAPPLY(row.referencia)" [loading]="command.busy()" (onClick)="unapply(row.id)" />
                }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4">{{ ui.NO_APPLICATIONS }}</td></tr></ng-template>
        </p-table>
      </section>

      <app-data-dialog [(visible)]="applyVisible" [heading]="advance.APPLY_TITLE(p.numero)"
        [help]="advance.APPLY_HELP((p.disponible ?? 0).toFixed(2))" [confirmLabel]="advance.APPLY" [fields]="applyFields()"
        [busy]="command.busy()" [failure]="command.failure()" [error]="command.error()" (confirmed)="apply($event)" />

      <app-motivo-dialog [(visible)]="reverseVisible" [heading]="ui.REVERSE_TITLE(p.numero)" [help]="ui.REVERSE_MESSAGE"
        [confirmLabel]="ui.REVERSE" [busy]="acting()" (confirmed)="reverse($event)" />
    }
  `,
  styles: `
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 1rem 0 0; }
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

  readonly advance = ANTICIPOS_PAGO_UI;
  readonly command = injectCommand();
  private readonly submission = new IdempotentSubmission();
  readonly applyVisible = signal(false);
  readonly pending = signal<CuentaResumen[]>([]);
  readonly applyFields = computed<DataField[]>(() => [
    { key: 'documentoId', label: PAGOS_UI.INVOICE, type: 'select', required: true,
      options: this.pending().map(d => ({ value: d.id, label: `${d.referencia} · ${d.numeroDocumento} · ${d.saldo.toFixed(2)}` })) },
    { key: 'importe', label: PAGOS_UI.AMOUNT, type: 'money', required: true, min: 0.01, max: this.payment()?.disponible },
  ]);

  constructor() { this.load(); }

  openApply(): void {
    this.command.clear();
    this.applyVisible.set(true);
    this.api.listar({ proveedorId: this.payment()!.proveedorId, conSaldo: true }, 0, 100)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => this.pending.set(page.contenido.filter(d => d.estado === 'PENDIENTE' || d.estado === 'PARCIAL')),
        error: () => this.error.set(this.ui.LOAD_ERROR),
      });
  }

  apply(values: DataValues): void {
    const line = { documentoId: values['documentoId'] as number, importe: values['importe'] as number };
    this.command.run(this.api.aplicarAnticipo(this.id, [line], this.submission.keyFor(line)), this.advance.APPLIED, payment => {
      this.payment.set(payment);
      this.applyVisible.set(false);
      this.submission.reset();
    });
  }

  unapply(applicationId: number): void {
    this.command.run(this.api.desaplicar(this.id, applicationId), this.advance.UNAPPLIED, payment => this.payment.set(payment));
  }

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
