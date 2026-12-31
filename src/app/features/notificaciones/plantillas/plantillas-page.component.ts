import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { EMPTY, expand, forkJoin, reduce } from 'rxjs';
import { CANAL_LABELS, NOTIFICACIONES_UI } from '@core/constants';
import type { CanalAviso, Plantilla, TipoEvento } from '@core/models';
import { NotificacionService, SessionService } from '@core/services';
import { notificacionError } from '../notificaciones-errors';
import { PlantillaDialogComponent } from './plantilla-dialog.component';

const PAGE = 100;
const CHANNELS: readonly CanalAviso[] = ['bandeja', 'correo'];
const UI = NOTIFICACIONES_UI.TEMPLATES;

@Component({
  selector: 'app-plantillas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, TagModule, PlantillaDialogComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="common.REFRESH" icon="pi pi-refresh" severity="secondary" [outlined]="true" [disabled]="loading()" (onClick)="load()" />
    </div>

    @if (!canWrite()) { <p class="muted">{{ common.READ_ONLY }}</p> }
    @if (notice()) { <p-message severity="success" role="status" [text]="notice()" /> }

    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [ariaLabel]="ui.TITLE" /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      </div>
    } @else {
      <div class="filters surface-panel">
        <div class="filter">
          <label for="template-search">{{ ui.SEARCH }}</label>
          <input pInputText id="template-search" type="search" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </div>
      </div>
      <ul class="events">
        @for (row of rows(); track row.type.codigo) {
          <li class="card">
            <div class="card-head"><h2>{{ row.type.nombre }}</h2></div>
            @if (row.type.privado) { <p class="muted">{{ row.type.sensible ? ui.SENSITIVE : ui.PRIVATE }}</p> }
            @for (channel of row.channels; track channel.channel) {
              <div class="channel">
                <span class="channel-name">{{ channel.label }}</span>
                <p-tag [value]="channel.status" [severity]="channel.own ? 'success' : 'secondary'" />
                <p-button size="small" [label]="channel.action" [text]="true"
                  [icon]="canWrite() ? 'pi pi-pencil' : 'pi pi-eye'"
                  [ariaLabel]="ui.ACTION_ARIA(channel.action, channel.label, row.type.nombre)"
                  (onClick)="edit(row.type, channel.channel)" />
              </div>
            }
          </li>
        } @empty {
          <li class="empty-msg">{{ ui.EMPTY }}</li>
        }
      </ul>
    }

    @if (editing(); as target) {
      <app-plantilla-dialog [tipo]="target.type" [canal]="target.channel" [plantillas]="templates()" [canWrite]="canWrite()"
        (saved)="onSaved($event)" (closed)="close()" />
    }
  `,
  styleUrl: '../notificaciones.scss',
  styles: `
    .events { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr)); gap: 0.75rem; margin: 0; padding: 0; list-style: none; }
    .channel { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .channel-name { min-width: 4.5rem; }
    .channel p-button { margin-left: auto; }
  `,
})
export class PlantillasPageComponent {
  private readonly api = inject(NotificacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);

  readonly ui = UI;
  readonly common = NOTIFICACIONES_UI.COMMON;
  readonly canWrite = computed(() => this.session.can('notificaciones.plantilla.gestionar'));
  private readonly types = signal<TipoEvento[]>([]);
  readonly templates = signal<Plantilla[]>([]);
  readonly query = signal('');
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly notice = signal('');
  readonly editing = signal<{ type: TipoEvento; channel: CanalAviso } | null>(null);

  readonly rows = computed(() => {
    const query = this.query().trim().toLowerCase();
    const templates = this.templates();
    return this.types()
      .filter(type => type.nombre.toLowerCase().includes(query))
      .map(type => ({
        type,
        channels: CHANNELS.filter(channel => !type.privado || channel === 'correo').map(channel => {
          const languages = templates.filter(t => t.tipoEvento === type.codigo && t.canal === channel).map(t => t.idioma);
          const own = languages.length > 0;
          return {
            channel,
            own,
            label: CANAL_LABELS[channel],
            status: own ? UI.OWN(languages.join(', ')) : UI.BASE,
            action: !this.canWrite() ? UI.VIEW : own ? UI.EDIT : UI.CUSTOMIZE,
          };
        }),
      }));
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    forkJoin([this.api.tipos(), this.allTemplates()]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ([types, templates]) => {
        this.types.set(types);
        this.templates.set(templates);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(notificacionError(error, UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  edit(type: TipoEvento, channel: CanalAviso): void {
    this.notice.set('');
    this.editing.set({ type, channel });
  }

  close(): void {
    this.editing.set(null);
    this.refreshTemplates();
  }

  onSaved(message: string): void {
    this.notice.set(message);
    this.close();
  }

  private refreshTemplates(): void {
    this.allTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: templates => this.templates.set(templates),
      error: error => this.loadError.set(notificacionError(error, UI.LOAD_ERROR)),
    });
  }

  private allTemplates() {
    const page = (number: number) => this.api.plantillas(number, PAGE);
    return page(0).pipe(
      expand(result => (result.pagina + 1) * PAGE < result.total ? page(result.pagina + 1) : EMPTY),
      reduce((all: Plantilla[], result) => [...all, ...result.contenido], []),
    );
  }
}
