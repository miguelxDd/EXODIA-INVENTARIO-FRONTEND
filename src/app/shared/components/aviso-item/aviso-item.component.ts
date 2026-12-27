import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { NOTIFICACIONES_UI } from '@core/constants/notificaciones.constants';
import type { Aviso } from '@core/models/notificaciones.model';
import { AvisosService } from '@core/services/avisos.service';
import { SessionService } from '@core/services/session.service';
import { avisoDestino } from '@core/utils/aviso-destino';

/** One inbox notice: opening it marks it read and goes to its screen. */
@Component({
  selector: 'app-aviso-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule],
  host: { '[class.unread]': '!aviso().leido' },
  template: `
    <button type="button" class="body" (click)="open()">
      <span class="title">
        @if (!aviso().leido) { <span class="dot" aria-hidden="true"></span><span class="visually-hidden">{{ ui.UNREAD }}:</span> }
        {{ aviso().titulo }}
      </span>
      <span class="text">{{ aviso().texto }}</span>
      @if (aviso().referencia; as reference) {
        <span class="reference" [class.reference--link]="navigable()">{{ reference.codigo }}</span>
      }
      <span class="date">
        {{ aviso().creadoEn | date: 'dd/MM/yyyy HH:mm' }}
        @if (external()) { <i class="pi pi-external-link" aria-hidden="true"></i><span class="visually-hidden">{{ ui.EXTERNAL }}</span> }
      </span>
    </button>
    @if (!aviso().leido) {
      <p-button icon="pi pi-check" [text]="true" [rounded]="true" severity="secondary" (onClick)="markRead()"
        [ariaLabel]="ui.MARK_ONE_ARIA(aviso().titulo)" [title]="ui.MARK_ONE" />
    }
  `,
  styles: `
    :host { display: flex; align-items: flex-start; gap: 0.25rem; padding: 0.625rem 0.5rem;
      border-bottom: 1px solid var(--p-content-border-color); min-width: 0; }
    .body { display: flex; flex: 1; flex-direction: column; gap: 0.2rem; min-width: 0; padding: 0.125rem 0.25rem; border: 0;
      border-radius: var(--radius-sm); background: transparent; color: var(--p-text-color); text-align: left; cursor: pointer; }
    .body:hover { background: var(--p-content-hover-background); }
    .body:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }
    .title, .text { overflow-wrap: anywhere; }
    .title { font-weight: 500; }
    :host(.unread) .title { font-weight: 700; }
    .dot { display: inline-block; width: 0.5rem; height: 0.5rem; margin-right: 0.25rem; border-radius: 50%; background: var(--p-primary-color); }
    .text { font-size: 0.875rem; white-space: pre-line; }
    .reference { font-size: 0.8125rem; font-weight: 600; overflow-wrap: anywhere; }
    .reference--link { color: var(--p-primary-color); text-decoration: underline; }
    .date { font-size: 0.75rem; color: var(--p-text-muted-color); }
  `,
})
export class AvisoItemComponent {
  private readonly avisos = inject(AvisosService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly aviso = input.required<Aviso>();
  readonly opened = output<void>();
  readonly failed = output<void>();
  readonly ui = NOTIFICACIONES_UI.INBOX;

  private readonly target = computed(() => avisoDestino(this.aviso(), module => this.session.can(module)));
  readonly navigable = computed(() => this.target() !== null);
  readonly external = computed(() => {
    const target = this.target();
    return !!target && 'external' in target;
  });

  open(): void {
    const target = this.target();
    if (!this.aviso().leido) this.markRead();
    if (!target) return;
    this.opened.emit();
    if ('external' in target) window.open(target.external, '_blank', 'noopener,noreferrer');
    else void this.go(target.commands, target.queryParams);
  }

  // Some screens read the address only when created: leave first if already inside one.
  private async go(commands: string[], queryParams?: Record<string, string>): Promise<void> {
    if (this.router.url.startsWith(commands.slice(0, 2).join('/'))) {
      await this.router.navigateByUrl('/', { skipLocationChange: true });
    }
    await this.router.navigate(commands, { queryParams });
  }

  markRead(): void {
    // Not tied to this component: the panel closes while the request is still running.
    this.avisos.markRead(this.aviso()).subscribe({ error: () => this.failed.emit() });
  }
}
