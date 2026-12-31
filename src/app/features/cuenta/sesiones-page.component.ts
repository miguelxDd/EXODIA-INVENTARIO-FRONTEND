import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ACCOUNT_UI } from '@core/constants/cuentas.constants';
import type { SesionAbiertaResponse } from '@core/models/cuenta.model';
import { CuentaService } from '@core/services/cuenta.service';
import { SessionService } from '@core/services/session.service';
import { browserSummary } from '../administracion/auditoria/auditoria-utils';
import { AccountNavComponent } from './account-nav.component';
import { accountError } from './account-error';

interface SessionCard extends SesionAbiertaResponse {
  device: string;
  company: string;
}

@Component({
  selector: 'app-sesiones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [DatePipe, ButtonModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule, TagModule, AccountNavComponent],
  template: `
    <p-confirmDialog />
    <div class="page-header"><div><h1>{{ ui.SESSIONS_TITLE }}</h1><p>{{ ui.SESSIONS_SUBTITLE }}</p></div></div>
    <app-account-nav />

    @if (notice()) { <p-message severity="success" role="status">{{ notice() }}</p-message> }
    @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }

    @if (loading()) {
      <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()" />
      <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
    } @else {
      <section class="surface-panel" [attr.aria-label]="ui.SESSIONS_TITLE">
        @if (cards().length) {
          <ul class="device-list">
            @for (item of cards(); track item.id) {
              <li class="device-card">
                <div>
                  <strong>{{ item.device }}</strong>
                  @if (item.actual) { <p-tag [value]="ui.SESSION_CURRENT" severity="info" /> }
                  <dl>
                    <div><dt>{{ ui.SESSION_COMPANY }}</dt><dd>{{ item.company }}</dd></div>
                    @if (item.ip) { <div><dt>{{ ui.SESSION_IP }}</dt><dd>{{ item.ip }}</dd></div> }
                    <div><dt>{{ ui.SESSION_LAST_USE }}</dt><dd>{{ (item.ultimoUsoEn ?? item.creadaEn) | date: 'short' }}</dd></div>
                    <div><dt>{{ ui.SESSION_SINCE }}</dt><dd>{{ item.creadaEn | date: 'short' }}</dd></div>
                    <div><dt>{{ ui.SESSION_EXPIRES }}</dt><dd>{{ item.expiraEn | date: 'short' }}</dd></div>
                  </dl>
                </div>
                <p-button type="button" [label]="ui.SESSION_CLOSE" [ariaLabel]="ui.SESSION_CLOSE_ARIA(item.device)"
                  severity="secondary" [outlined]="true" size="small" [disabled]="busy()" (onClick)="confirmClose(item)" />
              </li>
            }
          </ul>
        } @else {
          <p class="empty-msg">{{ ui.SESSIONS_EMPTY }}</p>
        }
        <div class="account-actions session-actions">
          <p-button type="button" [label]="ui.SESSION_CLOSE_OTHERS" severity="secondary" [outlined]="true"
            [disabled]="busy() || !others()" (onClick)="confirmOthers()" />
          <p-button type="button" [label]="ui.SESSION_CLOSE_ALL" severity="danger" [outlined]="true" [disabled]="busy()" (onClick)="confirmAll()" />
        </div>
      </section>
    }
  `,
  styles: [`.session-actions { margin-top: var(--space-md); } p-tag { margin-left: .5rem; }`],
})
export class SesionesPageComponent {
  private readonly service = inject(CuentaService);
  private readonly session = inject(SessionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ACCOUNT_UI;

  private readonly sessions = signal<SesionAbiertaResponse[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly notice = signal('');
  readonly error = signal('');

  // The current one first, then the latest used.
  readonly cards = computed<SessionCard[]>(() => this.sessions()
    .map(item => ({ ...item, device: browserSummary(item.dispositivo), company: item.nombreEmpresa ?? ACCOUNT_UI.SESSION_UNKNOWN_COMPANY }))
    .sort((a, b) => Number(b.actual) - Number(a.actual) || (b.ultimoUsoEn ?? b.creadaEn).localeCompare(a.ultimoUsoEn ?? a.creadaEn)));
  readonly others = computed(() => this.sessions().some(item => !item.actual));

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.sessions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.sessions.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(this.ui.SESSIONS_LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  confirmClose(item: SessionCard): void {
    // Closing the session in use is signing out.
    if (item.actual) this.ask(this.ui.CONFIRM_CURRENT, () => void this.session.logout());
    else this.ask(this.ui.CONFIRM_ONE(item.device), () => this.close(item.id));
  }

  confirmOthers(): void {
    this.ask(this.ui.CONFIRM_OTHERS, () => this.closeMany(true));
  }

  confirmAll(): void {
    this.ask(this.ui.CONFIRM_ALL, () => this.closeMany(false));
  }

  private ask(message: string, accept: () => void): void {
    this.confirmation.confirm({
      header: this.ui.CONFIRM_HEADER,
      message,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CONFIRM_ACCEPT,
      rejectLabel: this.ui.CANCEL,
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept,
    });
  }

  private close(id: string): void {
    this.begin();
    this.service.closeSession(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.finish(this.ui.SESSION_CLOSED),
      error: error => {
        // Someone else closed it first: the list is what needs updating.
        if ((error as { status?: number }).status === 404) return this.finish(this.ui.SESSION_GONE);
        this.busy.set(false);
        this.error.set(accountError(error));
      },
    });
  }

  private closeMany(keepCurrent: boolean): void {
    this.begin();
    this.service.closeSessions(keepCurrent).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => keepCurrent ? this.finish(this.ui.OTHERS_CLOSED) : void this.session.logout(),
      error: error => {
        this.busy.set(false);
        this.error.set(accountError(error));
      },
    });
  }

  private begin(): void {
    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
  }

  private finish(message: string): void {
    this.busy.set(false);
    this.notice.set(message);
    this.load();
  }
}
