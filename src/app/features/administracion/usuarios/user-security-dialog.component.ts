import { DOCUMENT, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import type { Subscription } from 'rxjs';
import { ACCOUNT_UI, USER_SECURITY_UI } from '@core/constants/cuentas.constants';
import type { UsuarioResponse } from '@core/models';
import type { EnlaceRestablecimientoResponse, SesionAbiertaResponse } from '@core/models/cuenta.model';
import { SessionService } from '@core/services/session.service';
import { UsuarioService } from '@core/services/usuario.service';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { readApiError } from '@core/utils/api-error';
import { adminErrorMessage } from '../admin-errors';
import { browserSummary } from '../auditoria/auditoria-utils';

/** Open sessions of a member in this company and the assisted password reset. */
@Component({
  selector: 'app-user-security-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule, RequiereDeshabilitarDirective],
  template: `
    <p-dialog [header]="title()" [visible]="!!user()" (visibleChange)="$event || closed.emit()" [modal]="true"
      [draggable]="false" styleClass="dialog-md">
      <h3>{{ ui.SESSIONS }}</h3>
      @if (loading()) {
        <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner strokeWidth="3" /></div>
      } @else if (loadError()) {
        <p-message severity="error" [text]="loadError()" />
        <p-button type="button" icon="pi pi-refresh" [label]="retry" severity="secondary" (onClick)="load()" />
      } @else if (cards().length) {
        <ul class="device-list">
          @for (item of cards(); track item.id) {
            <li class="device-card">
              <div>
                <strong>{{ item.device }}</strong>
                <dl>
                  @if (item.ip) { <div><dt>{{ ipLabel }}</dt><dd>{{ item.ip }}</dd></div> }
                  <div><dt>{{ lastUse }}</dt><dd>{{ (item.ultimoUsoEn ?? item.creadaEn) | date: 'short' }}</dd></div>
                </dl>
              </div>
            </li>
          }
        </ul>
      } @else {
        <p class="empty-msg">{{ ui.EMPTY }}</p>
      }

      @if (sessionsNotice()) { <p-message severity="success" role="status">{{ sessionsNotice() }}</p-message> }
      @if (sessionsError()) { <p-message severity="error" role="alert">{{ sessionsError() }}</p-message> }

      @if (self()) {
        <p class="field-hint">{{ ui.SELF }}</p>
      } @else {
        @if (confirming()) {
          <p role="alert">{{ question() }}</p>
          <div class="account-actions">
            <p-button type="button" severity="danger" [label]="ui.CLOSE_CONFIRM" [loading]="closing()" (onClick)="closeSessions()" />
            <p-button type="button" severity="secondary" [text]="true" [label]="ui.CANCEL" (onClick)="confirming.set(false)" />
          </div>
        } @else if (cards().length) {
          <p-button type="button" severity="danger" [outlined]="true" icon="pi pi-sign-out" [label]="ui.CLOSE_ALL"
            appRequiereDeshabilitar="accesos.usuario.cerrar_sesiones" (onClick)="confirming.set(true)" />
        }

        <h3>{{ ui.RESET }}</h3>
        <p class="field-hint">{{ ui.RESET_HELP }}</p>
        @if (link(); as reset) {
          <p>{{ ui.RESET_LINK }}</p>
          <code class="reset-link">{{ reset.enlace }}</code>
          <p class="field-hint">{{ expiry() }}</p>
          <p-button type="button" icon="pi pi-copy" severity="secondary" [outlined]="true" [label]="ui.RESET_COPY" (onClick)="copy()" />
          <p class="field-hint" role="status">{{ copyFeedback() }}</p>
        } @else {
          @if (resetError()) { <p-message severity="error" role="alert">{{ resetError() }}</p-message> }
          <div>
            <p-button type="button" icon="pi pi-link" severity="secondary" [outlined]="true" [label]="ui.RESET_GENERATE"
              [loading]="generating()" appRequiereDeshabilitar="accesos.usuario.restablecer" (onClick)="generate()" />
          </div>
        }
      }
      <ng-template #footer>
        <p-button type="button" [label]="ui.CLOSE" (onClick)="closed.emit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    h3 { margin: 1.25rem 0 .5rem; font-size: 1rem; }
    h3:first-child { margin-top: 0; }
    p-message { display: block; margin: .5rem 0; }
    .reset-link { display: block; margin-top: .25rem; overflow-wrap: anywhere; user-select: all; }
  `],
})
export class UserSecurityDialogComponent {
  private readonly service = inject(UsuarioService);
  private readonly session = inject(SessionService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = USER_SECURITY_UI;
  readonly retry = ACCOUNT_UI.RETRY;
  readonly lastUse = ACCOUNT_UI.SESSION_LAST_USE;
  readonly ipLabel = ACCOUNT_UI.SESSION_IP;

  readonly user = input<UsuarioResponse | null>(null);
  readonly closed = output<void>();

  private readonly sessions = signal<SesionAbiertaResponse[]>([]);
  private pending?: Subscription;
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly confirming = signal(false);
  readonly closing = signal(false);
  readonly sessionsNotice = signal('');
  readonly sessionsError = signal('');
  readonly generating = signal(false);
  readonly resetError = signal('');
  readonly copyFeedback = signal('');
  readonly link = signal<EnlaceRestablecimientoResponse | null>(null);

  readonly title = computed(() => this.ui.TITLE(this.user()?.usuario ?? ''));
  readonly question = computed(() => this.ui.CLOSE_QUESTION(this.user()?.usuario ?? ''));
  readonly self = computed(() => this.user()?.usuario.toLowerCase() === this.session.username().toLowerCase());
  readonly cards = computed(() => this.sessions().map(item => ({ ...item, device: browserSummary(item.dispositivo) })));
  readonly expiry = computed(() => {
    const reset = this.link();
    return reset ? this.ui.RESET_ONCE(new Date(reset.venceEn).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' })) : '';
  });

  constructor() {
    // The link is shown once: every opening or closing starts from nothing.
    effect(() => {
      const user = this.user();
      untracked(() => {
        this.pending?.unsubscribe();
        this.sessions.set([]);
        this.link.set(null);
        this.confirming.set(false);
        this.closing.set(false);
        this.generating.set(false);
        this.sessionsNotice.set('');
        this.sessionsError.set('');
        this.resetError.set('');
        this.copyFeedback.set('');
        if (user) this.load();
      });
    });
  }

  load(): void {
    const user = this.user();
    if (!user) return;
    this.pending?.unsubscribe();
    this.loading.set(true);
    this.loadError.set('');
    this.pending = this.service.sessions(user.usuarioId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.sessions.set(list);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  closeSessions(): void {
    const user = this.user();
    if (!user || this.closing()) return;
    this.closing.set(true);
    this.sessionsError.set('');
    this.service.closeSessions(user.usuarioId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (this.user() !== user) return;
        this.closing.set(false);
        this.confirming.set(false);
        this.sessionsNotice.set(this.ui.CLOSED);
        this.load();
      },
      error: error => {
        this.closing.set(false);
        this.sessionsError.set(adminErrorMessage(error, this.ui.CLOSE_ERROR));
      },
    });
  }

  generate(): void {
    const user = this.user();
    if (!user || this.generating()) return;
    this.generating.set(true);
    this.resetError.set('');
    this.service.resetLink(user.usuarioId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: reset => {
        // A link of the previous member must never show under another name.
        if (this.user() !== user) return;
        this.generating.set(false);
        // Without a public base address the API answers a path.
        this.link.set({ ...reset, enlace: new URL(reset.enlace.replace(/^\//, ''), this.document.baseURI).href });
      },
      error: error => {
        this.generating.set(false);
        this.resetError.set(readApiError(error).codigo === 'ACC-002'
          ? this.ui.RESET_DENIED : adminErrorMessage(error, this.ui.RESET_ERROR));
      },
    });
  }

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.link()?.enlace ?? '');
      this.copyFeedback.set(this.ui.RESET_COPIED);
    } catch {
      this.copyFeedback.set(this.ui.RESET_COPY_FAILED);
    }
  }
}
