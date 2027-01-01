import { Signal, computed, inject } from '@angular/core';
import { SessionService } from '@core/services/session.service';

/** Wording that announces a second person is wrong for whoever may approve their own work. */
export function secondSignatureText<T>(usual: T, exempt: T): Signal<T> {
  const session = inject(SessionService);
  return computed(() => session.sinSegundaFirma() ? exempt : usual);
}
