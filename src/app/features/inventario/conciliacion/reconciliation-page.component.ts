import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { RECONCILIATION_UI } from '@core/constants';
import { ConciliacionResponse } from '@core/models';
import { ConciliacionService, SessionService } from '@core/services';
import { hasCompanyScope } from '@core/utils/scope-options';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { differenceRows } from './reconciliation-view';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { RequiereDirective } from '@shared/directives/requiere.directive';

@Component({
  selector: 'app-reconciliation-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RequiereDirective, DayTimePipe, LoadErrorComponent, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TooltipModule],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      @if (allowed) {
      <div class="actions">
        <p-button *appRequiere="'inventario.conciliacion.ejecutar'" type="button" [label]="ui.NOTIFY" icon="pi pi-bell" severity="secondary" [outlined]="true" [pTooltip]="ui.NOTIFY_HINT"
          [disabled]="loading()" (onClick)="run(true)" />
        <p-button *appRequiere="'inventario.conciliacion.ejecutar'" type="button" [label]="ui.RUN" icon="pi pi-refresh" [disabled]="loading()" (onClick)="run(false)" />
      </div>
      }
    </div>
    <section class="surface-panel">

      @if (!allowed) {
        <p-message severity="info" [text]="ui.NEEDS_COMPANY_SCOPE" />
      } @else if (loading()) {
        <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [attr.aria-label]="ui.RUN" /></div>
      } @else if (error()) {
        <app-load-error [message]="error()!" (retry)="run(false)" />
      } @else if (result(); as r) {
        <p-message [severity]="r.cuadra ? 'success' : 'warn'" [text]="r.cuadra ? ui.BALANCED : ui.UNBALANCED(r.totalDiferencias)" />
        <p class="field-hint">{{ ui.RUN_AT }} {{ r.ejecutadaEn | appDayTime }}</p>

        @if (rows().length) {
          <h2 class="section-title">{{ ui.DIFFERENCES }}</h2>
          <p-table [value]="rows()" responsiveLayout="scroll" styleClass="p-datatable-sm">
            <ng-template pTemplate="header">
              <tr><th>{{ ui.COLUMNS.RULE }}</th><th>{{ ui.COLUMNS.RECORD }}</th><th>{{ ui.COLUMNS.EXPECTED }}</th><th>{{ ui.COLUMNS.FOUND }}</th></tr>
            </ng-template>
            <ng-template pTemplate="body" let-d>
              <tr><td>{{ d.rule }}</td><td>{{ d.record }}</td><td>{{ d.expected }}</td><td>{{ d.found }}</td></tr>
            </ng-template>
          </p-table>
        }

        <h2 class="section-title">{{ ui.RULES }}</h2>
        <p-table [value]="r.reglas" responsiveLayout="scroll" styleClass="p-datatable-sm">
          <ng-template pTemplate="header">
            <tr><th>{{ ui.COLUMNS.RULE }}</th><th class="num">{{ ui.COLUMNS.COUNT }}</th></tr>
          </ng-template>
          <ng-template pTemplate="body" let-rule>
            <tr><td>{{ rule.descripcion }}</td><td class="num">{{ rule.diferencias }}</td></tr>
          </ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .num { text-align: right; }
    .section-title { font-size: 1.1rem; }
  `,
})
export class ReconciliationPageComponent {
  private readonly service = inject(ConciliacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = RECONCILIATION_UI;
  readonly allowed = hasCompanyScope(inject(SessionService).scope());
  readonly result = signal<ConciliacionResponse | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly rows = computed(() => {
    const result = this.result();
    return result ? differenceRows(result.diferencias, result.reglas) : [];
  });

  constructor() {
    if (this.allowed) this.run(false);
  }

  run(notify: boolean): void {
    this.loading.set(true);
    this.error.set(null);
    (notify ? this.service.cuadrarYAvisar() : this.service.cuadrar()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: error => {
        this.error.set(inventarioErrorMessage(error, RECONCILIATION_UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }
}
