import { Injectable, effect, signal, untracked } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { ScanFeedback, ScanFeedbackSeverity, ScanScopeVerdict } from '@core/models';
import { ScanScope } from './scan-scope';

// Stack of scopes: the most recent one receives every reading until it is released.
@Injectable({ providedIn: 'root' })
export class ScanScopeService {
  private readonly stack = signal<readonly ScanScope[]>([]);

  readonly active = () => this.stack().length > 0;
  readonly feedback = signal<ScanFeedback | null>(null);

  claim(scope: ScanScope): () => void {
    this.stack.update(current => [...current, scope]);
    this.feedback.set(null);
    return () => {
      this.stack.update(current => current.filter(item => item !== scope));
      this.feedback.set(null);
    };
  }

  // Must run in an injection context: the claim follows `isActive` and ends with the owner.
  bind(scope: ScanScope, isActive: () => boolean = () => true): void {
    effect(onCleanup => {
      if (!isActive()) return;
      const release = untracked(() => this.claim(scope));
      onCleanup(release);
    });
  }

  offer(code: string): Observable<ScanScopeVerdict> {
    const scope = this.stack().at(-1);
    if (!scope) return of('pass');
    this.feedback.set(null);
    return scope.handle(code).pipe(catchError(() => of<ScanScopeVerdict>('handled')));
  }

  clear(): void {
    this.feedback.set(null);
  }

  notify(severity: ScanFeedbackSeverity, text: string): void {
    this.feedback.set({ severity, text });
  }
}
