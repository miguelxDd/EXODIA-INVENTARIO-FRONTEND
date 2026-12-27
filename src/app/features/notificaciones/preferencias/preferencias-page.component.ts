import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { CANAL_LABELS, NOTIFICACIONES_UI } from '@core/constants';
import type { CanalAviso, Preferencia } from '@core/models';
import { NotificacionService } from '@core/services';
import { notificacionError } from '../notificaciones-errors';

const CHANNELS: readonly CanalAviso[] = ['bandeja', 'correo'];
const keyOf = (item: Pick<Preferencia, 'tipoEvento' | 'canal'>) => `${item.tipoEvento}|${item.canal}`;

@Component({
  selector: 'app-preferencias-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, ToggleSwitchModule],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <a routerLink="/notificaciones">{{ ui.BACK }}</a>
    </div>
    @if (events().length) { <p class="hint">{{ ui.HINT }}</p> }

    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [ariaLabel]="ui.TITLE" /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      </div>
    } @else if (!events().length) {
      <p class="empty-msg">{{ ui.EMPTY }}</p>
    } @else {
      <ul class="events">
        @for (event of events(); track event.code) {
          <li>
            <span class="name">{{ event.name }}</span>
            @for (option of event.options; track option.key) {
              <label [for]="option.key">
                <p-toggleswitch [inputId]="option.key" [ngModel]="option.enabled" (ngModelChange)="toggle(option.key, $event)"
                  [disabled]="saving()" [ariaLabel]="ui.TOGGLE_ARIA(option.label, event.name)" />
                <span>{{ option.label }}</span>
              </label>
            }
          </li>
        }
      </ul>
      @if (saveError()) { <p-message severity="error" role="alert" [text]="saveError()" /> }
      @if (saved()) { <p-message severity="success" role="status" [text]="ui.SAVED" /> }
      <div class="actions">
        <p-button [label]="ui.SAVE" icon="pi pi-save" [loading]="saving()" [disabled]="!pending().length" (onClick)="save()" />
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.75rem; max-width: 48rem; }
    .page-header a { color: var(--p-primary-color); font-weight: 600; }
    .hint { margin: 0; color: var(--p-text-muted-color); font-size: 0.875rem; }
    .events { margin: 0; padding: 0; list-style: none; background: var(--panel-background); border: 1px solid var(--panel-border);
      border-radius: var(--radius-sm); }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.5rem; padding: 0.875rem 1rem; }
    li + li { border-top: 1px solid var(--p-content-border-color); }
    .name { flex: 1 1 14rem; font-weight: 600; }
    label { display: inline-flex; align-items: center; gap: 0.5rem; min-width: 6.5rem; }
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .actions { display: flex; justify-content: flex-end; }
    .empty-msg { text-align: center; padding: 2rem 1rem; color: var(--p-text-muted-color); }
  `,
})
export class PreferenciasPageComponent {
  private readonly api = inject(NotificacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = NOTIFICACIONES_UI.PREFERENCES;
  readonly common = NOTIFICACIONES_UI.COMMON;
  private readonly items = signal<Preferencia[]>([]);
  private readonly changes = signal<ReadonlyMap<string, boolean>>(new Map());
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly saved = signal(false);

  readonly events = computed(() => {
    const items = this.items();
    const changes = this.changes();
    return [...new Map(items.map(item => [item.tipoEvento, item.nombre]))].map(([code, name]) => ({
      code,
      name,
      options: CHANNELS.flatMap(channel => items
        .filter(item => item.tipoEvento === code && item.canal === channel)
        .map(item => ({ key: keyOf(item), label: CANAL_LABELS[channel], enabled: changes.get(keyOf(item)) ?? item.habilitado }))),
    }));
  });

  readonly pending = computed(() => {
    const changes = this.changes();
    return this.items()
      .filter(item => changes.has(keyOf(item)) && changes.get(keyOf(item)) !== item.habilitado)
      .map(item => ({ tipoEvento: item.tipoEvento, canal: item.canal, habilitado: !item.habilitado }));
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.preferencias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        this.items.set(items);
        this.changes.set(new Map());
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(notificacionError(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  toggle(key: string, enabled: boolean): void {
    this.saved.set(false);
    this.changes.update(changes => new Map(changes).set(key, enabled));
  }

  save(): void {
    if (this.saving() || !this.pending().length) return;
    this.saving.set(true);
    this.saveError.set('');
    this.api.guardarPreferencias(this.pending()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        this.items.set(items);
        this.changes.set(new Map());
        this.saving.set(false);
        this.saved.set(true);
      },
      error: error => {
        this.saveError.set(notificacionError(error, this.ui.SAVE_ERROR));
        this.saving.set(false);
      },
    });
  }
}
