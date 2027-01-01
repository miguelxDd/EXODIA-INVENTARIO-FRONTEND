import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { COMPRAS_UI, POLITICA_UI } from '@core/constants';
import { VersionPoliticaCompras } from '@core/models';
import { OrdenCompraService } from '@core/services';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';

@Component({
  selector: 'app-politica-historial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, UsuarioNombreComponent],
  template: `
    @if (failed()) {
      <div role="alert">
        <p-message severity="error" [text]="ui.HISTORY_ERROR" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else if (versions(); as list) {
      <p-table [value]="list" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.HISTORY_COLUMNS.VERSION }}</th><th>{{ ui.HISTORY_COLUMNS.WHEN }}</th><th>{{ ui.HISTORY_COLUMNS.WHO }}</th>
            <th>{{ ui.HISTORY_COLUMNS.ORIGIN }}</th><th>{{ ui.HISTORY_COLUMNS.PROFILE }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.version }}</td>
            <td>{{ row.registradoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td><app-usuario-nombre [id]="row.usuarioId" /></td>
            <td>{{ originText(row) }}</td>
            <td>{{ profileText(row) }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="5" class="empty-msg">{{ ui.HISTORY_EMPTY }}</td></tr></ng-template>
      </p-table>
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" /></div>
    }
  `,
  styles: `.empty-msg { text-align: center; padding: 1rem; color: var(--p-text-muted-color); }`,
})
export class PoliticaHistorialComponent {
  private readonly api = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = POLITICA_UI;
  readonly common = COMPRAS_UI.COMMON;

  /** The saved version: a new one reloads the list. */
  readonly version = input.required<number>();
  readonly versions = signal<VersionPoliticaCompras[] | null>(null);
  readonly failed = signal(false);

  constructor() {
    effect(() => {
      this.version();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.failed.set(false);
    this.api.historialPolitica().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.versions.set(list),
      error: () => this.failed.set(true),
    });
  }

  originText(row: VersionPoliticaCompras): string {
    return this.ui.ORIGINS[row.origen] ?? row.origen;
  }

  profileText(row: VersionPoliticaCompras): string {
    return row.politica.perfil ? this.ui.PROFILES[row.politica.perfil].LABEL : this.common.NO_VALUE;
  }
}
