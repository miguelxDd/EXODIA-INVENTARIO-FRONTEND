import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Subscription } from 'rxjs';
import { NOTIFICACIONES_UI } from '@core/constants';
import type { Aviso } from '@core/models';
import { AvisosService, NotificacionService } from '@core/services';
import { AvisoItemComponent } from '@shared/components/aviso-item/aviso-item.component';
import { notificacionError } from '../notificaciones-errors';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-bandeja-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, RouterLink, ButtonModule, MessageModule, PaginatorModule, ProgressSpinnerModule, ToggleSwitchModule,
    AvisoItemComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.MARK_ALL" icon="pi pi-check-circle" severity="secondary" [outlined]="true"
        [disabled]="!avisos.unread()" (onClick)="markAll()" />
    </div>
    <section class="surface-panel">

      <div class="toolbar">
        <label class="only" for="only-unread">
          <p-toggleswitch inputId="only-unread" [ngModel]="onlyUnread()" (ngModelChange)="filter($event)" />
          {{ ui.ONLY_UNREAD }}
        </label>
        <a routerLink="/notificaciones/preferencias">{{ ui.PREFERENCES }}</a>
      </div>

      @if (actionError()) { <p-message severity="error" role="alert" [text]="actionError()" /> }

      @if (loading()) {
        <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [ariaLabel]="ui.TITLE" /></div>
      } @else if (loadError()) {
        <div class="note" role="alert">
          <p-message severity="error" [text]="loadError()" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
        </div>
      } @else {
        @if (items().length) {
          <div class="list">
            @for (aviso of items(); track aviso.id) {
              <app-aviso-item [aviso]="aviso" (failed)="actionError.set(ui.MARK_ERROR)" />
            }
          </div>
        } @else {
          <p class="empty-msg">{{ onlyUnread() ? ui.EMPTY_UNREAD : ui.EMPTY }}</p>
        }
        @if (total() > pageSize) {
          <p-paginator [rows]="pageSize" [first]="first()" [totalRecords]="total()" (onPageChange)="onPage($event)" />
        }
      }
    </section>
  `,
  styles: `
    :host { display: block; max-width: 56rem; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem; }
    .toolbar a { color: var(--p-primary-color); font-weight: 600; }
    .only { display: inline-flex; align-items: center; gap: 0.5rem; }
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .list { border-radius: var(--radius-sm); }
    .empty-msg { text-align: center; padding: 2rem 1rem; color: var(--p-text-muted-color); }
  `,
})
export class BandejaPageComponent {
  private readonly api = inject(NotificacionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly avisos = inject(AvisosService);

  readonly ui = NOTIFICACIONES_UI.INBOX;
  readonly common = NOTIFICACIONES_UI.COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly items = signal<Aviso[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly onlyUnread = signal(false);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly actionError = signal('');
  private request?: Subscription;

  constructor() {
    let initial = true;
    effect(() => {
      this.avisos.revision();
      untracked(() => this.load(!initial));
      initial = false;
    });
  }

  load(silent = false): void {
    this.request?.unsubscribe();
    if (!silent) this.loading.set(true);
    this.loadError.set('');
    this.request = this.api.bandeja(this.onlyUnread(), this.first() / PAGE_SIZE, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          // Reading the last notice of the last page leaves it empty.
          if (!page.contenido.length && page.total && this.first()) {
            this.first.set((Math.ceil(page.total / PAGE_SIZE) - 1) * PAGE_SIZE);
            this.load(silent);
            return;
          }
          this.items.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: error => {
          this.loadError.set(notificacionError(error, this.ui.LOAD_ERROR));
          this.loading.set(false);
        },
      });
  }

  filter(onlyUnread: boolean): void {
    this.onlyUnread.set(onlyUnread);
    this.first.set(0);
    this.load();
  }

  onPage(event: PaginatorState): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  markAll(): void {
    this.actionError.set('');
    this.avisos.markAll().pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => this.actionError.set(this.ui.MARK_ERROR) });
  }
}
