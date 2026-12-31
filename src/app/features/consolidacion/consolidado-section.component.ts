import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { Subscription } from 'rxjs';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { Consolidado, GrupoConsolidacion } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { gestionError } from '@core/utils/gestion-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { EstadosTablaComponent } from './estados-tabla.component';

@Component({
  selector: 'app-consolidado-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule, LoadErrorComponent, RequiereDeshabilitarDirective,
    EstadosTablaComponent],
  template: `
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else if (data(); as d) {
      <div class="surface-panel">
      @if (d.pendientes.length) {
        <p-message severity="warn">
          <strong>{{ ui.PENDING }}</strong>
          <ul>@for (p of d.pendientes; track p) { <li>{{ p }}</li> }</ul>
        </p-message>
      }
      @if (actionError()) { <p-message severity="error" role="alert" [text]="actionError()!" /> }
      @if (published()) { <p-message severity="success" role="status" [text]="published()!" /> }
      <div class="action-buttons">
        <p-button [label]="ui.PUBLISH" icon="pi pi-lock" appRequiereDeshabilitar="consolidacion.estado.publicar"
          [requiereBloqueo]="d.publicable ? null : ui.PENDING" (onClick)="confirming.set(true)" />
      </div>
      <app-estados-tabla [data]="d" />
      </div>
    }
    <p-dialog [header]="ui.PUBLISH" [visible]="confirming()" (visibleChange)="confirming.set($event)" [modal]="true" styleClass="dialog-sm">
      <p>{{ ui.PUBLISH_CONFIRM }}</p>
      <ng-template #footer>
        <p-button type="button" [label]="labels.CANCEL" severity="secondary" [text]="true" (onClick)="confirming.set(false)" />
        <p-button type="button" [label]="labels.CONFIRM" [loading]="publishing()" (onClick)="publish()" />
      </ng-template>
    </p-dialog>
  `,
})
export class ConsolidadoSectionComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly group = input.required<GrupoConsolidacion>();
  readonly period = input.required<string>();

  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.VIEW;
  readonly data = signal<Consolidado | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly published = signal<string | null>(null);
  readonly confirming = signal(false);
  readonly publishing = signal(false);

  constructor() {
    effect(() => {
      this.period();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    this.published.set(null);
    this.request = this.api.consolidado(this.group().id, this.period()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => { this.data.set(data); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  publish(): void {
    if (this.publishing()) return;
    this.publishing.set(true);
    this.actionError.set(null);
    this.api.publicar(this.group().id, this.period()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: publication => {
        this.publishing.set(false);
        this.confirming.set(false);
        this.published.set(this.ui.PUBLISHED(publication.numero));
      },
      error: (e: unknown) => {
        this.publishing.set(false);
        this.confirming.set(false);
        this.actionError.set(gestionError(e, this.labels.ACTION_ERROR));
      },
    });
  }
}
