import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { ScanDestination } from '@core/models';

export interface ScanResolver {
  // Whether the session has the module this strategy needs; the chain skips it otherwise.
  isAvailable(): boolean;
  // null means "not mine"; an error means the lookup itself failed.
  resolve(code: string): Observable<ScanDestination | null>;
}

export const SCAN_RESOLVERS = new InjectionToken<readonly ScanResolver[]>('SCAN_RESOLVERS');
