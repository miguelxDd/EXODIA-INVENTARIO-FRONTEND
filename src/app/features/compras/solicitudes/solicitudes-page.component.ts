import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { COMPRAS_UI, SOLICITUD_UI } from '@core/constants';
import { EstadoSolicitud, SolicitudCompraResumen, PrioridadSolicitud } from '@core/models';
import { SolicitudCompraService } from '@core/services';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-solicitudes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, SelectModule, TableModule, TagModule,
    IsoDatePipe, RequiereDirective, UsuarioNombreComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'compras.solicitud.crear'" [label]="ui.NEW" icon="pi pi-plus" routerLink="/compras/solicitudes/nueva" />
    </div>
    <section class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="states" [formControl]="state" optionLabel="label" optionValue="value" [placeholder]="ui.ALL_STATES"
          [showClear]="true" [ariaLabel]="ui.FILTER_STATE" appendTo="body" />
      </div>
      @if (error()) {
        <div role="alert"><p-message severity="error" [text]="error()!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
        </div>
      } @else {
        <p-table [value]="requests()" [loading]="loading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.FIELDS.NUMBER }}</th><th>{{ ui.FIELDS.BRANCH }}</th><th>{{ ui.FIELDS.REASON }}</th>
              <th>{{ ui.FIELDS.NEEDED }}</th><th>{{ ui.FIELDS.REQUESTED_BY }}</th><th class="num">{{ ui.FIELDS.ESTIMATED_TOTAL }}</th><th>{{ ui.PRIORITY }}</th><th>{{ ui.FIELDS.STATE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/compras/solicitudes', row.id]">{{ row.numero }}</a></td>
              <td>{{ row.sucursalNombre ?? common.UNKNOWN_BRANCH }}</td>
              <td>{{ row.motivo }}</td>
              <td>{{ row.fechaRequerida | isoDate }}</td>
              <td><app-usuario-nombre [id]="row.creadoPor" /></td>
              <td class="num">{{ (row.montoEstimado | currency: 'USD' : 'symbol' : '1.2-2') ?? '—' }}</td>
              <td>
                @if (row.prioridad) { <p-tag [value]="ui.PRIORITIES[asPriority(row.prioridad)]" [severity]="ui.PRIORITY_SEVERITY[asPriority(row.prioridad)]" /> }
              </td>
              <td><p-tag [value]="ui.STATES[asState(row.estado)]" [severity]="ui.SEVERITY[asState(row.estado)]" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="8" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `.num { text-align: right; white-space: nowrap; } .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }`,
})
export class SolicitudesPageComponent {
  private readonly api = inject(SolicitudCompraService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly ui = SOLICITUD_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly size = 20;
  readonly states = Object.entries(SOLICITUD_UI.STATES).map(([value, label]) => ({ value: value as EstadoSolicitud, label }));
  readonly state = new FormControl<EstadoSolicitud | null>(null);
  readonly requests = signal<SolicitudCompraResumen[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.first.set(0);
      this.load();
    });
    this.load();
  }

  asPriority(value: PrioridadSolicitud): PrioridadSolicitud { return value; }

  asState(value: unknown): EstadoSolicitud { return value as EstadoSolicitud; }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.listar(this.state.value, this.first() / this.size, this.size)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.requests.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }
}
