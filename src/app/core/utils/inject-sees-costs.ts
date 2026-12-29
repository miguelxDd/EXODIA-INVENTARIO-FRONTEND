import { Signal, computed, inject } from '@angular/core';
import { SessionService } from '@core/services/session.service';

/** La API no entrega costos sin la acción; las pantallas quitan sus columnas. */
export function injectSeesCosts(): Signal<boolean> {
  const session = inject(SessionService);
  return computed(() => session.can('inventario.costo.consultar'));
}
