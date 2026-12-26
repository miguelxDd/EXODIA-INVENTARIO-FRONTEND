import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, takeWhile, toArray } from 'rxjs';
import { ScanDestination, ScanOutcome } from '@core/models';
import { SCAN_RESOLVERS } from './scan/scan-resolver';
import { isUnknownCodeError } from './scan/scan-errors';

interface ResolverStep {
  readonly destination: ScanDestination | null;
  readonly failed: boolean;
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
        catchError(error => of<ResolverStep>({ destination: null, failed: !isUnknownCodeError(error) })),
      )),
      takeWhile(step => step.destination === null, true),
      toArray(),
      map((steps): ScanOutcome => {
        const destination = steps.at(-1)?.destination;
        if (destination) return { status: 'resolved', code, destination };
        return steps.some(step => step.failed) ? { status: 'failed', code } : { status: 'not-found', code };
      }),
    );
  }
}
