import { Injectable, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, Subject, switchMap, tap } from 'rxjs';
import { ScanOutcome } from '@core/models';
import { ScanResolutionService } from './scan-resolution.service';

// Resolves a reading (laser or camera) and takes the user to the right screen.
@Injectable({ providedIn: 'root' })
export class ScanHandlerService {
  private readonly router = inject(Router);
  private readonly resolution = inject(ScanResolutionService);
  private readonly readings = new Subject<string>();
  private readonly results = new Subject<ScanOutcome>();

  readonly resolving = signal(false);
  readonly outcomes$: Observable<ScanOutcome> = this.results.asObservable();

  constructor() {
    this.readings.pipe(
      tap(() => this.resolving.set(true)),
      switchMap(code => this.resolution.resolve(code)),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(outcome => {
      this.resolving.set(false);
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
