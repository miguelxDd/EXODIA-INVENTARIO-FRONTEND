import { Injectable, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, Subject, concatMap, finalize, of, switchMap, tap } from 'rxjs';
import { SCAN_UI } from '@core/constants';
import { ScanOutcome } from '@core/models';
import { ErpLink, parseErpLink } from '@core/utils/erp-link';
import { ScanResolutionService } from './scan-resolution.service';
import { ScanScopeService } from './scan/scan-scope.service';
import { SessionService } from './session.service';

// Gives each reading (laser or camera) to the open document's scope or, failing that, resolves it and navigates.
@Injectable({ providedIn: 'root' })
export class ScanHandlerService {
  private readonly router = inject(Router);
  private readonly resolution = inject(ScanResolutionService);
  private readonly scopes = inject(ScanScopeService);
  private readonly session = inject(SessionService);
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
    const link = parseErpLink(code);
    if (link && this.session.isForeignCompany(link.companyCode)) {
      this.openForeign(link);
    } else if (code.trim()) {
      this.readings.next(link?.code ?? code);
    }
  }

  // Never resolved here: the same code may name something else in the active company.
  private openForeign({ code, companyCode }: ErpLink): void {
    if (this.scopes.active()) {
      this.scopes.notify('warn', SCAN_UI.LINK.FOREIGN(this.session.companyName() || SCAN_UI.LINK.COMPANY_FALLBACK));
    } else {
      void this.router.navigate(['/e', code], { queryParams: { em: companyCode } });
    }
  }
}
