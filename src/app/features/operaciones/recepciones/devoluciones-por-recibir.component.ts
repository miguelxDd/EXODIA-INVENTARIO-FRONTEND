import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { INVENTARIO_UI } from '@core/constants';
import { DevolucionPorRecibir } from '@core/models';
import { SessionService, VentaService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';

/** Devoluciones de clientes ya aprobadas que Bodega todavía no ha recibido. */
@Component({
  selector: 'app-devoluciones-por-recibir',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, DecimalPipe, BodegaLabelComponent, ProductoLabelComponent, RequiereDirective],
  template: `
    @if (error()) {
      <div class="row" role="alert">
        <p-message severity="warn" [text]="error()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    }
    @if (pending().length) {
      <section aria-labelledby="dpr-titulo">
        <h2 id="dpr-titulo">{{ ui.PENDING_RETURNS }}</h2>
        @for (item of pending(); track item.devolucionId) {
          <article class="card">
            <p class="row"><strong>{{ item.numero }}</strong> <span>{{ item.ventaNumero }}</span> <app-bodega-label [id]="item.bodegaId" /></p>
            <p class="flat">{{ item.motivo }}</p>
            <ul>
              @for (line of item.lineas; track $index) {
                <li>{{ line.cantidad | number:'1.0-4' }} × <app-producto-label [id]="line.productoId" /></li>
              }
            </ul>
            <div><p-button *appRequiere="'inventario.recepcion.crear'" [label]="ui.RECEIVE" icon="pi pi-inbox" size="small"
              (onClick)="receive.emit(item)" /></div>
          </article>
        }
      </section>
    }
  `,
  styles: `
    section { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 1rem; }
    h2 { margin: 0; font-size: 1.1rem; }
    ul { margin: 0; padding-left: 1.25rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 0; }
    .flat { margin: 0; }
    .card { display: flex; flex-direction: column; gap: 0.4rem; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; }
  `,
})
export class DevolucionesPorRecibirComponent implements OnInit {
  private readonly ventas = inject(VentaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly allowed = inject(SessionService).can('ventas.devolucion.por_recibir');

  readonly receive = output<DevolucionPorRecibir>();
  readonly ui = INVENTARIO_UI.RECEPCIONES;
  readonly common = INVENTARIO_UI.COMMON;
  readonly pending = signal<readonly DevolucionPorRecibir[]>([]);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (!this.allowed) return;
    this.error.set(null);
    this.ventas.devolucionesPorRecibir().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: pending => this.pending.set(pending),
      error: err => this.error.set(inventarioErrorMessage(err, this.ui.PENDING_RETURNS_ERROR)),
    });
  }
}
