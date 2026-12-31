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
import { Observable } from 'rxjs';
import { ANTICIPOS_PAGO_UI, CUENTAS_UI, NOTAS_UI, PAGOS_UI } from '@core/constants';
import { Cuenta, EstadoPago } from '@core/models';
import { CuentaPorPagarService } from '@core/services';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-cuenta-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule,
    ToastModule, MotivoDialogComponent, UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective],
  templateUrl: './cuenta-detail-page.component.html',
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 0; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; overflow-wrap: anywhere; }
    .num { text-align: right; white-space: nowrap; }
    .buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  `,
})
export class CuentaDetailPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly reservedLabel = ANTICIPOS_PAGO_UI.RESERVED;
  readonly ui = CUENTAS_UI;
  readonly pay = PAGOS_UI;
  readonly notesUi = NOTAS_UI;
  readonly account = signal<Cuenta | null>(null);
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly holdVisible = signal(false);
  readonly error = signal<string | null>(null);

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: account => {
        this.account.set(account);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  paymentState(value: unknown): EstadoPago { return value as EstadoPago; }

  revertNote(note: number, application: number): void {
    this.acting.set(true);
    this.error.set(null);
    this.api.revertirNota(note, application).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.acting.set(false);
        this.toast.add({ severity: 'success', summary: this.notesUi.REVERTED_OK });
        this.load();
      },
      error: () => {
        this.acting.set(false);
        this.error.set(this.ui.ACTION_ERROR);
      },
    });
  }

  hold(motivo: string): void {
    this.run(this.api.retener(this.id, this.account()!.version, motivo), this.ui.HELD_OK);
  }

  release(): void {
    this.run(this.api.liberar(this.id, this.account()!.version), this.ui.RELEASED_OK);
  }

  private run(action: Observable<Cuenta>, message: string): void {
    this.acting.set(true);
    this.error.set(null);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: account => {
        this.account.set(account);
        this.acting.set(false);
        this.holdVisible.set(false);
        this.toast.add({ severity: 'success', summary: message });
      },
      error: (err: { status?: number }) => {
        this.acting.set(false);
        this.holdVisible.set(false);
        const conflict = err.status === 409;
        this.error.set(conflict ? this.ui.CONFLICT : this.ui.ACTION_ERROR);
        if (conflict) this.load();
      },
    });
  }
}
