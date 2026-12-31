import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { CAJAS_UI } from '@core/constants';
import { EstadoTurno } from '@core/models';
import { CajaService } from '@core/services';
import { resourceError } from '@core/utils/money-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { UsdPipe } from '@shared/pipes/usd.pipe';

@Component({
  selector: 'app-turnos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, SelectModule, TableModule, TagModule, LoadErrorComponent, UsuarioNombreComponent, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header"><div><h1>{{ ui.SHIFTS.TITLE }}</h1><p>{{ ui.SHIFTS.SUBTITLE }}</p></div></div>
    <div class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="states" [formControl]="state" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.SHIFTS.ALL_STATES" [ariaLabel]="ui.STATE" appendTo="body" />
      </div>
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.SHIFT.REGISTER }}</th><th>{{ ui.SHIFTS.CASHIER }}</th>
              <th class="num">{{ ui.SHIFTS.DIFFERENCE }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/cajas/turnos', row.id]">{{ row.numero }}</a></td>
              <td>{{ row.puntoVentaCodigo }} · {{ row.puntoVentaNombre }}</td>
              <td><app-usuario-nombre [id]="row.cajeroId" /></td>
              <td class="num">{{ row.diferencia === null || row.diferencia === undefined ? '—' : (row.diferencia | usd) }}</td>
              <td><p-tag [value]="stateName(row.estado)" [severity]="row.estado === 'CERRADO' ? 'success' : 'warn'" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.SHIFTS.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
  `,
})
export class TurnosPageComponent {
  private readonly api = inject(CajaService);

  readonly ui = CAJAS_UI;
  readonly size = 20;
  readonly state = new FormControl<EstadoTurno | null>(null);
  readonly states = Object.entries(CAJAS_UI.SHIFTS.STATES).map(([value, label]) => ({ value, label }));
  readonly first = signal(0);
  private readonly stateValue = toSignal(this.state.valueChanges, { initialValue: null });
  readonly resource = rxResource({
    params: () => ({ state: this.stateValue(), page: this.first() / this.size }),
    stream: ({ params }) => this.api.turnos(params.state, params.page, this.size),
  });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.first.set(0));
  }

  stateName(state: unknown): string { return this.ui.SHIFTS.STATES[state as EstadoTurno]; }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }
}
