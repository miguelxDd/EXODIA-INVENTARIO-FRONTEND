import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { Subscription } from 'rxjs';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { EnvioBalanza, GrupoConsolidacion } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { gestionError } from '@core/utils/gestion-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';

@Component({
  selector: 'app-envios-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ProgressSpinnerModule, TableModule, LoadErrorComponent],
  template: `
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <div class="surface-panel">
      <p-table [value]="items()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ labels.MEMBERS.COMPANY }}</th><th class="num">{{ ui.REVISION }}</th><th class="num">{{ ui.ACCOUNTS }}</th>
            <th>{{ ui.SENT }}</th></tr>
        </ng-template>
        <ng-template #body let-s>
          <tr><td>{{ name(s.empresaId) }}</td><td class="num">{{ s.revision }}</td><td class="num">{{ s.cuentas }}</td>
            <td>{{ s.enviadoEn | date: 'dd/MM/yyyy HH:mm' }}</td></tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="4" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }
  `,
})
export class EnviosSectionComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly group = input.required<GrupoConsolidacion>();
  readonly period = input.required<string>();

  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.SENDS;
  readonly items = signal<EnvioBalanza[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.period();
      untracked(() => this.load());
    });
  }

  name(companyId: number): string {
    return this.group().miembros.find(m => m.empresaId === companyId)?.nombre ?? '—';
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.envios(this.group().id, this.period()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => { this.items.set(items); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }
}
