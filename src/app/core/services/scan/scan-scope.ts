import { Observable } from 'rxjs';
import { ScanScopeVerdict } from '@core/models';

// A document that claims readings while it is open. 'pass' hands the code to the global resolution.
export interface ScanScope {
  handle(code: string): Observable<ScanScopeVerdict>;
}
