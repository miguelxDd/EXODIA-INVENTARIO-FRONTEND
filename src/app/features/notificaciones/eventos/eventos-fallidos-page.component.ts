import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { Subscription } from 'rxjs';
import { NOTIFICACIONES_UI } from '@core/constants';
import type { EventoFallido, ReprocesoEventos } from '@core/models';
import { NotificacionService } from '@core/services';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { errorStatus, notificacionError } from '../notificaciones-errors';

const PAGE_SIZE = 20;
const UI = NOTIFICACIONES_UI.FAILED;
const COMMON = NOTIFICACIONES_UI.COMMON;

@Component({
  selector: 'app-eventos-fallidos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    DatePipe, FormsModule, ReactiveFormsModule, ButtonModule, CheckboxModule, ConfirmDialogModule, InputNumberModule,
    MessageModule, PaginatorModule, ProgressSpinnerModule, MotivoDialogComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="common.REFRESH" icon="pi pi-refresh" severity="secondary" [outlined]="true" [disabled]="loading()" (onClick)="refresh()" />
    </div>

    @if (notice()) { <p-message severity="success" role="status" [text]="notice()" /> }
    @if (actionError()) { <p-message severity="error" role="alert" [text]="actionError()" /> }

    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [ariaLabel]="ui.TITLE" /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      </div>
    } @else if (!rows().length) {
      <p class="empty-msg">{{ ui.EMPTY }}</p>
    } @else {
      <div class="bulk surface-panel">
        <div class="limit">
          <label for="reprocess-limit">{{ ui.LIMIT }}</label>
          <p-inputnumber inputId="reprocess-limit" [formControl]="limit" [useGrouping]="false" [min]="1" [max]="1000" />
          @if (limit.invalid) { <small class="field-error" role="alert">{{ ui.LIMIT_INVALID }}</small> }
        </div>
        <p-button [label]="ui.REPROCESS_SELECTED" icon="pi pi-replay" [disabled]="!selection().size || busy() || limit.invalid"
          (onClick)="reprocessSelected()" />
        <p-button [label]="ui.REPROCESS_ALL" severity="secondary" [outlined]="true" [disabled]="busy() || limit.invalid"
          (onClick)="confirmReprocessAll()" />
        @if (selection().size) { <span class="muted" role="status">{{ ui.SELECTED(selection().size) }}</span> }
      </div>

      <ul class="events">
        @for (row of rows(); track $index) {
          <li class="card">
            <div class="card-head">
              <span class="title">
                @if (row.event.eventoId; as id) {
                  <p-checkbox [binary]="true" [ngModel]="selection().has(id)" (ngModelChange)="select(id, $event)"
                    [ariaLabel]="ui.SELECT_ARIA(row.name, row.date)" />
                }
                <strong>{{ row.name }}</strong>
              </span>
              <span class="muted">{{ row.event.fallidoEn | date: 'dd/MM/yyyy HH:mm' }}</span>
            </div>
            <dl>
              <dt>{{ ui.REASON }}</dt><dd>{{ row.event.motivo ?? common.NO_VALUE }}</dd>
              <dt>{{ ui.ATTEMPTS }}</dt><dd>{{ row.event.intentos }}</dd>
              <dt>{{ ui.REPROCESSES }}</dt><dd>{{ row.event.reprocesos }}</dd>
              <dt>{{ ui.FIELDS }}</dt><dd>{{ row.fields }}</dd>
            </dl>
            @if (row.event.eventoId) {
              <div class="card-actions">
                <p-button size="small" [label]="ui.DISCARD" icon="pi pi-trash" severity="danger" [text]="true" [disabled]="busy()"
                  [ariaLabel]="ui.DISCARD_ARIA(row.name, row.date)" (onClick)="askDiscard(row.event)" />
              </div>
            } @else {
              <p class="muted">{{ ui.UNIDENTIFIED }}</p>
            }
          </li>
        }
      </ul>
      @if (total() > pageSize) {
        <p-paginator [rows]="pageSize" [first]="first()" [totalRecords]="total()" (onPageChange)="onPage($event)" />
      }
    }

    <app-motivo-dialog [visible]="!!discarding()" (visibleChange)="discarding.set(null)" [heading]="ui.DISCARD_TITLE"
      [help]="ui.DISCARD_HELP" [confirmLabel]="ui.DISCARD" [maxLength]="500" [busy]="busy()" [error]="discardError()"
      (confirmed)="discard($event)" />
    <p-confirmDialog />
  `,
  styleUrl: '../notificaciones.scss',
  styles: `
    .bulk { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; margin-bottom: 1rem; }
    .limit { display: flex; flex-direction: column; gap: 0.25rem; }
    .limit label { font-size: 0.8125rem; color: var(--p-text-muted-color); }
    .events { display: grid; gap: 0.75rem; margin: 0; padding: 0; list-style: none; }
    .title { display: inline-flex; align-items: center; gap: 0.5rem; }
  `,
})
export class EventosFallidosPageComponent {
  private readonly api = inject(NotificacionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly common = COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly limit = new FormControl<number | null>(100, [Validators.required, Validators.min(1), Validators.max(1000)]);

  private readonly items = signal<EventoFallido[]>([]);
  private readonly names = signal<ReadonlyMap<string, string>>(new Map());
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly notice = signal('');
  readonly busy = signal(false);
  readonly selection = signal<ReadonlySet<string>>(new Set());
  readonly discarding = signal<EventoFallido | null>(null);
  readonly discardError = signal('');
  private request?: Subscription;

  readonly rows = computed(() => this.items().map(event => ({
    event,
    name: this.names().get(event.tipoEvento ?? '') ?? COMMON.UNKNOWN_EVENT,
    date: event.fallidoEn ? new Date(event.fallidoEn).toLocaleString('es-SV') : COMMON.NO_VALUE,
    fields: event.campos.join(', ') || COMMON.NO_VALUE,
  })));

  constructor() {
    this.api.tipos().pipe(takeUntilDestroyed()).subscribe({
      next: types => this.names.set(new Map(types.map(type => [type.codigo, type.nombre]))),
      // Without names the rows still show the failure reason.
      error: () => undefined,
    });
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadError.set('');
    this.selection.set(new Set());
    this.request = this.api.eventosFallidos(this.first() / PAGE_SIZE, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          if (!page.contenido.length && page.total && this.first()) {
            this.first.set((Math.ceil(page.total / PAGE_SIZE) - 1) * PAGE_SIZE);
            this.load();
            return;
          }
          this.items.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: error => {
          this.loadError.set(notificacionError(error, UI.LOAD_ERROR));
          this.loading.set(false);
        },
      });
  }

  refresh(): void {
    this.notice.set('');
    this.actionError.set('');
    this.load();
  }

  onPage(event: PaginatorState): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  select(id: string, selected: boolean): void {
    this.selection.update(current => {
      const next = new Set(current);
      if (selected) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  reprocessSelected(): void {
    const eventoIds = [...this.selection()];
    if (eventoIds.length) this.reprocess({ eventoIds, limite: this.limit.value! });
  }

  confirmReprocessAll(): void {
    if (this.limit.invalid) return;
    const limite = this.limit.value!;
    this.confirmation.confirm({
      header: UI.REPROCESS_ALL,
      message: UI.REPROCESS_ALL_CONFIRM(limite),
      acceptLabel: UI.REPROCESS_ALL,
      rejectLabel: COMMON.CANCEL,
      accept: () => this.reprocess({ todos: true, limite }),
    });
  }

  reprocess(request: ReprocesoEventos): void {
    if (this.busy() || this.limit.invalid) return;
    this.begin();
    this.api.reprocesar(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => this.done(UI.REPROCESSED(result.reprocesados)),
      error: error => {
        this.busy.set(false);
        this.actionError.set(notificacionError(error, UI.ACTION_ERROR));
      },
    });
  }

  askDiscard(event: EventoFallido): void {
    this.discardError.set('');
    this.discarding.set(event);
  }

  discard(motivo: string): void {
    const id = this.discarding()?.eventoId;
    if (!id || this.busy()) return;
    this.begin();
    this.api.descartarEvento(id, motivo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.done(UI.DISCARDED),
      error: error => {
        this.busy.set(false);
        // Someone else already took it out of the queue.
        if (errorStatus(error) === 404) {
          this.discarding.set(null);
          this.actionError.set(notificacionError(error, UI.ACTION_ERROR));
          this.load();
        } else {
          this.discardError.set(notificacionError(error, UI.ACTION_ERROR));
        }
      },
    });
  }

  private begin(): void {
    this.busy.set(true);
    this.notice.set('');
    this.actionError.set('');
    this.discardError.set('');
  }

  private done(message: string): void {
    this.busy.set(false);
    this.discarding.set(null);
    this.notice.set(message);
    this.load();
  }
}
