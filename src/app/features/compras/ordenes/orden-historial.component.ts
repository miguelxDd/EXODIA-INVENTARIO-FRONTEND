import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { COMPRAS_UI } from '@core/constants';
import { HistorialOrden, OrdenCompra } from '@core/models';
import { OrdenCompraService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { OrdenEstadoTagComponent } from './orden-estado-tag.component';
import { UiError, serverDetail } from './orden-utils';

interface HistoryState {
  readonly loading: boolean;
  readonly entries: HistorialOrden[];
  readonly error: string | null;
}

@Component({
  selector: 'app-orden-historial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, UsuarioNombreComponent,
    OrdenEstadoTagComponent],
  template: `
    <section aria-labelledby="oc-det-history">
      <h2 id="oc-det-history">{{ ui.SECTION }}</h2>
      @if (state().loading) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" /></div>
      } @else if (state().error) {
        <div class="failed" role="alert">
          <p-message severity="error" [text]="state().error!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="retry()" />
        </div>
      } @else if (!state().entries.length) {
        <p class="empty-msg">{{ ui.EMPTY }}</p>
      } @else {
        <p-table [value]="state().entries" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.DATE }}</th>
              <th>{{ ui.ACTION }}</th>
              <th>{{ ui.USER }}</th>
              <th>{{ ui.STATE }}</th>
              <th class="num">{{ ui.VERSION }}</th>
              <th>{{ ui.DETAIL }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-entry>
            <tr>
              <td class="nowrap">{{ entry.registradoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td>{{ actionLabel(entry) }}</td>
              <td><app-usuario-nombre [id]="entry.usuarioId" /></td>
              <td><app-orden-estado-tag [estado]="entry.estado" /></td>
              <td class="num">{{ entry.versionDocumento }}</td>
              <td class="detail">{{ entry.detalle || common.NO_VALUE }}</td>
            </tr>
          </ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .failed { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .detail { min-width: 14rem; overflow-wrap: anywhere; }
    .empty-msg { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
  `,
})
export class OrdenHistorialComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);

  readonly order = input.required<OrdenCompra>();
  readonly ui = COMPRAS_UI.HISTORY;
  readonly common = COMPRAS_UI.COMMON;
  readonly state = signal<HistoryState>({ loading: true, entries: [], error: null });

  private readonly attempt = signal(0);
  // Any change of the stored order adds an entry.
  private readonly revision = computed(() => {
    const { id, version, estado } = this.order();
    return `${id}:${version}:${estado}:${this.attempt()}`;
  });

  constructor() {
    toObservable(this.revision).pipe(
      switchMap(() => this.ordenes.historial(this.order().id).pipe(
        map((entries): HistoryState => ({ loading: false, entries, error: null })),
        catchError((err: UiError) => of<HistoryState>({ loading: false, entries: [], error: this.message(err) })),
        startWith<HistoryState>({ loading: true, entries: [], error: null }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(state => this.state.set(state));
  }

  actionLabel(entry: HistorialOrden): string {
    return this.ui.ACTIONS[entry.accion] ?? entry.accion;
  }

  retry(): void {
    this.attempt.update(n => n + 1);
  }

  private message(err: UiError): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    return serverDetail(err) || this.ui.LOAD_ERROR;
  }
}
