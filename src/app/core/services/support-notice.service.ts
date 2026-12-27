import { Injectable, signal } from '@angular/core';
import type { ApiError } from '@core/models';

/** Holds the last server or network failure so the user can give its tracking code to support. */
@Injectable({ providedIn: 'root' })
export class SupportNoticeService {
  private readonly current = signal<ApiError | null>(null);
  readonly failure = this.current.asReadonly();

  report(error: ApiError): void {
    if ((error.estado === 0 || error.estado >= 500) && error.correlacion) this.current.set(error);
  }
}
