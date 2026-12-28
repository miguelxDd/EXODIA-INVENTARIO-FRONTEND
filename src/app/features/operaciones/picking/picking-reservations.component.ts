import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageModule } from 'primeng/message';
import { RESERVATIONS_UI } from '@core/constants';
import { PickingReservaResponse } from '@core/models';
import { PickingService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';

/** What the order still holds and where to take it from. */
@Component({
  selector: 'app-picking-reservations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MessageModule, LocationLabelComponent, ProductoLabelComponent],
  template: `
    <h4>{{ ui.PICKING_TITLE }}</h4>
    @if (error()) {
      <p-message severity="error" [text]="error()!" />
    } @else if (holds() === null) {
      <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
    } @else {
      <ul>
        @for (hold of holds(); track hold.reservaId) {
          <li>
            <app-producto-label [id]="hold.productoId" /> · <code>{{ hold.codigoBarras }}</code> · {{ hold.cantidadPendiente }}
            @if (hold.ubicacionId) { · <app-location-label [bodegaId]="warehouseId()" [ubicacionId]="hold.ubicacionId" /> }
          </li>
        } @empty {
          <li>{{ ui.PICKING_EMPTY }}</li>
        }
      </ul>
    }
  `,
  styles: `
    h4 { margin: 0.75rem 0 0.25rem; font-size: 0.95rem; }
    ul { margin: 0; padding-left: 1.2rem; }
  `,
})
export class PickingReservationsComponent implements OnInit {
  private readonly service = inject(PickingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly orderId = input.required<number>();
  readonly warehouseId = input.required<number>();

  readonly ui = RESERVATIONS_UI;
  readonly holds = signal<PickingReservaResponse[] | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.service.reservas(this.orderId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: holds => this.holds.set(holds),
      error: error => this.error.set(inventarioErrorMessage(error, RESERVATIONS_UI.PICKING_ERROR)),
    });
  }
}
