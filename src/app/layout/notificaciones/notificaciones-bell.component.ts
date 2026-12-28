import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { Popover, PopoverModule } from 'primeng/popover';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { Subscription } from 'rxjs';
import { NOTIFICACIONES_UI } from '@core/constants/notificaciones.constants';
import type { Aviso } from '@core/models/notificaciones.model';
import { AvisosService } from '@core/services/avisos.service';
import { NotificacionService } from '@core/services/notificacion.service';
import { AvisoItemComponent } from '@shared/components/aviso-item/aviso-item.component';

const PANEL_SIZE = 8;

@Component({
  selector: 'app-notificaciones-bell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, MessageModule, PopoverModule, ProgressSpinnerModule, AvisoItemComponent],
  template: `
    <button #trigger type="button" class="bell" (click)="panel.toggle($event)" aria-haspopup="dialog"
      [attr.aria-expanded]="open()" [attr.aria-controls]="open() ? panelId : null"
      [attr.aria-label]="ui.BELL(avisos.unread())">
      <i class="pi pi-bell" aria-hidden="true"></i>
      @if (avisos.unread()) { <span class="badge" aria-hidden="true">{{ ui.BADGE(avisos.unread()) }}</span> }
    </button>
    <span class="visually-hidden" role="status">{{ avisos.lastTitle() && ui.ARRIVED(avisos.lastTitle()) }}</span>

    <p-popover #panel [ariaLabel]="ui.TITLE" [style]="{ width: 'min(24rem, 94vw)' }" [focusOnShow]="false" (onShow)="shown()" (onHide)="open.set(false)">
      <ng-template #content>
        <div #dialog class="panel" [id]="panelId" role="dialog" aria-labelledby="notices-title" tabindex="-1" (keydown.escape)="close()">
          <header>
            <h2 id="notices-title">{{ ui.TITLE }}</h2>
            <p-button [label]="ui.MARK_ALL" icon="pi pi-check-circle" size="small" [text]="true"
              [disabled]="!avisos.unread()" (onClick)="markAll()" />
          </header>

          @if (actionError()) { <p-message severity="error" role="alert" [text]="actionError()" /> }

          <div class="list">
            @if (loading()) {
              <div class="state" role="status"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" [ariaLabel]="ui.TITLE" /></div>
            } @else if (loadError()) {
              <div class="state" role="alert">
                <p-message severity="error" [text]="ui.LOAD_ERROR" />
                <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
              </div>
            } @else {
              @for (aviso of items(); track aviso.id) {
                <app-aviso-item [aviso]="aviso" (opened)="panel.hide()" (failed)="actionError.set(ui.MARK_ERROR)" />
              } @empty {
                <p class="state">{{ ui.EMPTY }}</p>
              }
            }
          </div>

          <footer>
            <a routerLink="/notificaciones" (click)="panel.hide()">{{ ui.SEE_ALL }}</a>
            <a routerLink="/notificaciones/preferencias" (click)="panel.hide()">{{ ui.PREFERENCES }}</a>
          </footer>
        </div>
      </ng-template>
    </p-popover>
  `,
  styles: `
    .bell { position: relative; display: inline-grid; place-items: center; width: 2.5rem; height: 2.5rem; border: 0; border-radius: 50%;
      background: transparent; color: var(--p-text-muted-color); cursor: pointer; }
    .bell:hover { background: var(--p-content-hover-background); }
    .bell:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }
    .badge { position: absolute; top: 0.15rem; right: 0; min-width: 1.1rem; padding: 0 0.25rem; border-radius: var(--radius-full);
      background: var(--p-red-600); color: #fff; font-size: 0.6875rem; font-weight: 700; line-height: 1.1rem; text-align: center; }
    .panel { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; outline: none; }
    header, footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
    h2 { margin: 0; font-size: 1rem; }
    footer a { color: var(--p-primary-color); font-size: 0.875rem; font-weight: 600; }
    .list { max-height: min(60vh, 26rem); overflow-y: auto; }
    .state { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; margin: 0; padding: 1.5rem 0.5rem;
      color: var(--p-text-muted-color); text-align: center; }
  `,
})
export class NotificacionesBellComponent {
  private readonly api = inject(NotificacionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly avisos = inject(AvisosService);
  private readonly popover = viewChild.required<Popover>('panel');
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');

  readonly ui = NOTIFICACIONES_UI.INBOX;
  readonly common = NOTIFICACIONES_UI.COMMON;
  readonly panelId = 'app-notices-panel';
  readonly open = signal(false);
  readonly items = signal<Aviso[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly actionError = signal('');
  private request?: Subscription;

  constructor() {
    afterNextRender(() => this.avisos.connect());
    this.destroyRef.onDestroy(() => this.avisos.disconnect());
    effect(() => {
      this.avisos.revision();
      untracked(() => {
        if (this.open()) this.load(true);
      });
    });
  }

  shown(): void {
    this.open.set(true);
    this.actionError.set('');
    this.load();
    this.dialog()?.nativeElement.focus();
  }

  close(): void {
    this.popover().hide();
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  load(silent = false): void {
    this.request?.unsubscribe();
    if (!silent) this.loading.set(true);
    this.loadError.set(false);
    this.request = this.api.bandeja(false, 0, PANEL_SIZE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.items.set(page.contenido);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  markAll(): void {
    this.actionError.set('');
    this.avisos.markAll().pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => this.actionError.set(this.ui.MARK_ERROR) });
  }
}
