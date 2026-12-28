import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, takeWhile, toArray } from 'rxjs';
import { ScanDestination, ScanOutcome } from '@core/models';
import { SCAN_RESOLVERS } from './scan/scan-resolver';
import { isUnknownCodeError } from './scan/scan-errors';
import { replacedLabelText } from '@core/utils/replaced-label';

interface ResolverStep {
  readonly destination: ScanDestination | null;
  readonly failed: boolean;
  readonly message?: string;
}

// Chain of responsibility: the first strategy that recognises the code wins.
@Injectable({ providedIn: 'root' })
export class ScanResolutionService {
  private readonly resolvers = inject(SCAN_RESOLVERS, { optional: true }) ?? [];

  resolve(rawCode: string): Observable<ScanOutcome> {
    const code = rawCode.trim();
    return from(this.resolvers.filter(resolver => resolver.isAvailable())).pipe(
      concatMap(resolver => resolver.resolve(code).pipe(
        map((destination): ResolverStep => ({ destination, failed: false })),
        catchError(error => of<ResolverStep>({
          destination: null, failed: !isUnknownCodeError(error), message: replacedLabelText(error) ?? undefined,
        })),
      )),
      // A replaced label is a final answer: no other strategy may claim the old code.
      takeWhile(step => step.destination === null && !step.message, true),
      toArray(),
      map((steps): ScanOutcome => {
        const destination = steps.at(-1)?.destination;
        if (destination) return { status: 'resolved', code, destination };
        const message = steps.find(step => step.message)?.message;
        if (message) return { status: 'failed', code, message };
        return steps.some(step => step.failed) ? { status: 'failed', code } : { status: 'not-found', code };
      }),
    );
  }
}
