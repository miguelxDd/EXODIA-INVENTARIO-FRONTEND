import { Injectable, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, Subject, concatMap, finalize, of, switchMap, tap } from 'rxjs';
import { ScanOutcome } from '@core/models';
import { ScanResolutionService } from './scan-resolution.service';
import { ScanScopeService } from './scan/scan-scope.service';

// Gives each reading (laser or camera) to the open document's scope or, failing that, resolves it and navigates.
@Injectable({ providedIn: 'root' })
export class ScanHandlerService {
  private readonly router = inject(Router);
  private readonly resolution = inject(ScanResolutionService);
  private readonly scopes = inject(ScanScopeService);
  private readonly readings = new Subject<string>();
  private readonly results = new Subject<ScanOutcome>();
  private pending = 0;

  readonly resolving = signal(false);
  readonly outcomes$: Observable<ScanOutcome> = this.results.asObservable();

  constructor() {
    // Ordered: two quick readings must both reach the document, in the sequence they were read.
    this.readings.pipe(
      tap(() => this.resolving.set(++this.pending > 0)),
      concatMap(code => this.scopes.offer(code).pipe(
        switchMap(verdict => verdict === 'pass' ? this.resolution.resolve(code) : of(null)),
        finalize(() => this.resolving.set(--this.pending > 0)),
      )),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(outcome => {
      if (!outcome) return;
      if (outcome.status === 'resolved') {
        const { commands, queryParams } = outcome.destination;
        void this.router.navigate([...commands], { queryParams });
      }
      this.results.next(outcome);
    });
  }

  handle(code: string): void {
    if (code.trim()) this.readings.next(code);
  }
}
