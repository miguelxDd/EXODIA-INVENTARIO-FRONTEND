import { HttpErrorResponse } from '@angular/common/http';

/** A 409 for a unit in use carries the list of places that use it. */
export function unitUses(error: HttpErrorResponse): string[] | null {
  const uses: unknown = error.status === 409 ? error.error?.datos : null;
  return Array.isArray(uses) && uses.length ? uses.map(String) : null;
}
