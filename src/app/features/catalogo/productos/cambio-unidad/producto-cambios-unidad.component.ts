import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { CATALOGO_UI, REFERENCE_UI } from '@core/constants';
import { CambioUnidadResponse, ProductoResponse, UnidadResponse } from '@core/models';
import { CambioUnidadService, SessionService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { canChangeBaseUnit, isOpenChange, shortUnit } from './cambio-unidad.utils';

/** `notice` shows only the warning of an open change; `history` shows the list and the action. */
@Component({
  selector: 'app-producto-cambios-unidad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, ButtonModule, MessageModule, TableModule, TagModule],
  template: `
    @if (mode() === 'notice') {
      @if (open(); as change) {
        <p-message severity="warn">
          <span>{{ ui.ACTIVE_NOTICE }}</span>
          <a [routerLink]="wizard()" [queryParams]="{ cambio: change.id }">{{ ui.ACTIVE_LINK }}</a>
        </p-message>
      }
    } @else if (error()) {
      <p-message severity="error" [text]="ui.HISTORY_ERROR" />
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
    } @else {
      @if (canStart()) {
        <div class="start">
          <a pButton [routerLink]="wizard()" severity="secondary">{{ ui.ACTION }}</a>
        </div>
      }
      <p-table [value]="rows()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>{{ ui.HISTORY_COLUMNS.DATE }}</th><th class="wide-only">{{ ui.HISTORY_COLUMNS.CHANGE }}</th>
            <th class="wide-only">{{ ui.HISTORY_COLUMNS.FACTOR }}</th><th class="wide-only">{{ ui.HISTORY_COLUMNS.STATE }}</th>
            <th><span class="sr-only">{{ common.ACTIONS }}</span></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.date | date: 'dd/MM/yyyy HH:mm' }}
              <span class="narrow-only">{{ row.change }}</span>
              <small class="narrow-only muted">{{ row.factor }}</small>
              <p-tag class="narrow-only" [value]="row.state" [severity]="row.severity" />
            </td>
            <td class="wide-only">{{ row.change }}</td>
            <td class="wide-only">{{ row.factor }}</td>
            <td class="wide-only"><p-tag [value]="row.state" [severity]="row.severity" /></td>
            <td><a [routerLink]="wizard()" [queryParams]="{ cambio: row.id }"
              [attr.aria-label]="ui.HISTORY_OPEN_ARIA((row.date | date: 'dd/MM/yyyy HH:mm') ?? '')">{{ ui.HISTORY_OPEN }}</a></td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="5" class="empty-msg">{{ ui.HISTORY_EMPTY }}</td></tr></ng-template>
      </p-table>
    }
  `,
  styles: `
    :host { display: block; }
    a[pButton] { text-decoration: none; }
    .start { display: flex; justify-content: flex-end; margin-bottom: 0.75rem; }
    td a, p-message a { color: var(--p-primary-color); margin-left: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .narrow-only { display: none; }
    @media (max-width: 900px) {
      .narrow-only { display: block; width: fit-content; }
      .wide-only { display: none; }
    }
  `,
})
export class ProductoCambiosUnidadComponent {
  private readonly service = inject(CambioUnidadService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly producto = input.required<ProductoResponse>();
  readonly units = input<readonly UnidadResponse[]>([]);
  readonly mode = input<'notice' | 'history'>('history');

  readonly ui = CATALOGO_UI.UNIT_CHANGE;
  readonly common = CATALOGO_UI.COMMON;
  readonly loading = signal(false);
  readonly error = signal(false);
  private readonly changes = signal<CambioUnidadResponse[]>([]);
  private readonly unitById = computed(() => new Map(this.units().map(u => [u.id, shortUnit(u)])));

  readonly wizard = computed(() => ['/catalogo', 'productos', this.producto().id, 'cambiar-unidad']);
  readonly open = computed(() => this.changes().find(isOpenChange) ?? null);
  readonly canStart = computed(() => canChangeBaseUnit(this.session) && !this.loading() && !this.open()
    && this.producto().tipo !== 'KIT' && this.producto().activo);
  readonly rows = computed(() => this.changes().map(c => {
    const from = this.unit(c.unidadAnteriorId);
    const to = this.unit(c.unidadNuevaId);
    return {
      id: c.id,
      date: c.creadoEn,
      change: this.ui.ARROW(from, to),
      factor: this.ui.PHRASE(from, formatQuantity(c.factor), to),
      state: this.ui.STATES[c.estado],
      severity: c.estado === 'COMPLETADO' ? 'success' as const : isOpenChange(c) ? 'warn' as const : 'secondary' as const,
    };
  }));

  constructor() {
    effect(() => {
      this.producto();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.service.delProducto(this.producto().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.changes.set(list); this.loading.set(false); },
      error: () => { this.error.set(true); this.loading.set(false); },
    });
  }

  private unit(id: number): string {
    return this.unitById().get(id) ?? REFERENCE_UI.UNIT_UNAVAILABLE;
  }
}
