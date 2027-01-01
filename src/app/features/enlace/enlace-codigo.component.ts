import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { Observable, catchError, combineLatest, filter, from, map, of, startWith, switchMap, tap } from 'rxjs';
import { SCAN_UI } from '@core/constants';
import { ScanDestination } from '@core/models';
import { ScanResolutionService } from '@core/services/scan-resolution.service';
import { SessionService } from '@core/services/session.service';
import { SwitchCompanyDialogComponent } from '../../layout/company/switch-company-dialog.component';

type LinkState =
  | { readonly status: 'searching' }
  | { readonly status: 'opening'; readonly destination: ScanDestination }
  | { readonly status: 'foreign'; readonly companyId: number | null }
  | { readonly status: 'not-found' }
  | { readonly status: 'failed'; readonly message?: string };

const UI = SCAN_UI.LINK;

@Component({
  selector: 'app-enlace-codigo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, ProgressSpinnerModule, SwitchCompanyDialogComponent],
  template: `
    <section class="link" aria-live="polite">
      @switch (state().status) {
        @case ('searching') {
          <p-progressSpinner ariaLabel="{{ ui.SEARCHING }}" />
          <h1>{{ ui.SEARCHING }}</h1>
        }
        @case ('opening') {
          <p-progressSpinner [ariaLabel]="title()" />
          <h1>{{ title() }}</h1>
        }
        @default {
          <i class="pi pi-qrcode" aria-hidden="true"></i>
          <h1>{{ title() }}</h1>
          <p>{{ hint() }}</p>
          <div class="actions">
            @if (otherCompany() !== null) {
              <p-button type="button" icon="pi pi-building" [label]="ui.SWITCH" (onClick)="switching.set(true)" />
            }
            @if (state().status === 'failed') {
              <p-button type="button" icon="pi pi-refresh" [label]="ui.RETRY" (onClick)="retry()" />
            }
            <p-button routerLink="/inicio" [label]="ui.HOME" severity="secondary" [outlined]="true" />
          </div>
        }
      }
    </section>
    @if (otherCompany() !== null) {
      <app-switch-company-dialog [(visible)]="switching" [preferred]="otherCompany()" [returnUrl]="url" />
    }
  `,
  styles: `
    .link { display: flex; flex-direction: column; align-items: center; gap: 0.75rem; padding: 3rem 1rem; text-align: center; }
    h1 { margin: 0; font-size: 1.25rem; overflow-wrap: anywhere; }
    p { margin: 0; color: var(--p-text-muted-color); overflow-wrap: anywhere; }
    i { font-size: 2.5rem; color: var(--p-text-muted-color); }
    .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; margin-top: 0.5rem; }
  `,
})
export class EnlaceCodigoComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly resolution = inject(ScanResolutionService);
  private readonly session = inject(SessionService);

  readonly ui = UI;
  readonly url = this.router.url;
  readonly switching = signal(false);
  private readonly attempt = signal(0);
  private readonly code = toSignal(this.route.paramMap.pipe(map(p => p.get('codigo') ?? '')), { initialValue: '' });
  private readonly company = toSignal(this.route.queryParamMap.pipe(map(p => p.get('em'))), { initialValue: null });

  readonly state = signal<LinkState>({ status: 'searching' });
  readonly otherCompany = computed(() => {
    const state = this.state();
    return state.status === 'foreign' ? state.companyId : null;
  });
  readonly title = computed(() => {
    const state = this.state();
    switch (state.status) {
      case 'searching': return UI.SEARCHING;
      case 'opening': return UI.OPENING(state.destination.label);
      case 'foreign': return UI.FOREIGN(this.session.companyName() || UI.COMPANY_FALLBACK);
      case 'not-found': return UI.NOT_FOUND;
      case 'failed': return UI.FAILED;
    }
  });
  readonly hint = computed(() => {
    const state = this.state();
    switch (state.status) {
      case 'foreign': return UI.FOREIGN_HINT;
      case 'not-found': return UI.NOT_FOUND_HINT(this.code());
      default: return state.status === 'failed' && state.message ? state.message : UI.FAILED_HINT;
    }
  });

  constructor() {
    combineLatest([
      toObservable(this.code), toObservable(this.company), toObservable(this.session.companyId), toObservable(this.attempt),
    ]).pipe(
      filter(([code, , companyId]) => !!code && companyId !== undefined),
      switchMap(([code, company]) => this.open(code, company)),
      tap(state => {
        this.state.set(state);
        if (state.status !== 'opening') return;
        const { commands, queryParams } = state.destination;
        void this.router.navigate([...commands], { queryParams, replaceUrl: true });
      }),
      takeUntilDestroyed(),
    ).subscribe();
  }

  retry(): void {
    this.attempt.update(n => n + 1);
  }

  private open(code: string, company: string | null): Observable<LinkState> {
    const searching: LinkState = { status: 'searching' };
    // A foreign code is never looked up: it may name something else here.
    const result: Observable<LinkState> = this.session.isForeignCompany(company)
      ? from(this.session.companies()).pipe(
        map(list => list.find(c => c.codigo?.toLowerCase() === company!.toLowerCase())?.id ?? null),
        catchError(() => of(null)),
        map((companyId): LinkState => ({ status: 'foreign', companyId })))
      : this.resolution.resolve(code).pipe(map((outcome): LinkState => outcome.status === 'resolved'
        ? { status: 'opening', destination: outcome.destination }
        : outcome.status === 'failed' ? { status: 'failed', message: outcome.message } : { status: 'not-found' }));
    return result.pipe(startWith(searching));
  }
}
