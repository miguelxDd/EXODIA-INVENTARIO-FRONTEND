import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { GASTOS_UI } from '@core/constants';
import { EstadoAnticipo, EstadoRendicion } from '@core/models';
import { GastoService, SessionService, UsuarioService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { allMembers } from '../../administracion/all-members';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';

type State = EstadoAnticipo | EstadoRendicion;

@Component({
  selector: 'app-gastos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, SelectModule, SelectButtonModule, TableModule, TagModule, ToastModule,
    DataDialogComponent, LoadErrorComponent, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="actions">
        <p-button [label]="ui.NEW_ADVANCE" icon="pi pi-wallet" severity="secondary" [outlined]="true" (onClick)="openAdvance()" />
        <p-button [label]="ui.NEW_REPORT" icon="pi pi-plus" routerLink="/finanzas/gastos/rendiciones/nueva" />
      </div>
    </div>
    <div class="surface-panel">
      <div class="page-toolbar">
        <p-selectbutton [options]="$any(ui.VIEWS)" [formControl]="view" optionLabel="label" optionValue="value" [allowEmpty]="false" />
        <p-select [options]="stateOptions()" [formControl]="state" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.ALL_STATES" [ariaLabel]="ui.STATE_FILTER" appendTo="body" />
      </div>
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.EMPLOYEE }}</th>
              <th>{{ showing() === 'anticipos' ? ui.REASON : ui.DETAIL }}</th><th class="num">{{ ui.AMOUNT }}</th>
              <th class="num">{{ showing() === 'anticipos' ? ui.BALANCE : ui.TO_REIMBURSE }}</th><th>{{ ui.STATE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/gastos', showing(), row.id]">{{ row.numero }}</a></td>
              <td>{{ row.fecha | isoDay }}</td>
              <td>{{ row.empleadoNombre }}</td>
              <td class="wrap">{{ row.motivo ?? row.descripcion }}</td>
              <td class="num">{{ row.importe ?? row.pagado | usd }}</td>
              <td class="num">{{ row.saldo ?? row.porReembolsar | usd }}</td>
              <td><p-tag [value]="stateText(row.estado)" [severity]="severity(row.estado)" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage>
            <tr><td colspan="7" class="empty">{{ showing() === 'anticipos' ? ui.EMPTY_ADVANCES : ui.EMPTY_REPORTS }}</td></tr>
          </ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="ui.NEW_ADVANCE" [confirmLabel]="ui.REQUEST" [fields]="fields()"
      [busy]="command.busy()" [error]="command.error()" [fieldErrors]="command.fieldErrors()" (confirmed)="request($event)" />
  `,
})
export class GastosPageComponent {
  private readonly api = inject(GastoService);
  private readonly users = inject(UsuarioService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly funds = inject(FundsLookup);
  private readonly submission = new IdempotentSubmission();

  readonly ui = GASTOS_UI;
  readonly command = injectCommand();
  readonly size = 20;
  readonly view = new FormControl<'anticipos' | 'rendiciones'>('anticipos', { nonNullable: true });
  readonly state = new FormControl<State | null>(null);
  readonly first = signal(0);
  readonly showing = toSignal(this.view.valueChanges, { initialValue: this.view.value });
  private readonly stateValue = toSignal(this.state.valueChanges, { initialValue: null });
  readonly visible = signal(false);
  private readonly employees = signal<{ value: number; label: string }[]>([]);
  readonly stateOptions = computed(() => Object.entries(this.showing() === 'anticipos' ? this.ui.ADVANCE_STATES : this.ui.REPORT_STATES)
    .map(([value, label]) => ({ value, label })));
  readonly resource = rxResource<{ contenido: unknown[]; total: number }, { view: string; state: State | null; page: number }>({
    params: () => ({ view: this.showing(), state: this.stateValue(), page: this.first() / this.size }),
    stream: ({ params }) => params.view === 'anticipos'
      ? this.api.anticipos(params.state as EstadoAnticipo | null, params.page, this.size)
      : this.api.rendiciones(params.state as EstadoRendicion | null, params.page, this.size),
  });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly fields = computed<DataField[]>(() => [
    ...(this.employees().length ? [{ key: 'empleadoId', label: this.ui.EMPLOYEE, type: 'select' as const, options: this.employees(),
      hint: this.ui.EMPLOYEE_HINT }] : []),
    { key: 'sucursalId', label: this.ui.BRANCH, type: 'select', options: this.funds.branches() },
    { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01 },
    { key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true },
  ]);

  constructor() {
    this.view.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.state.setValue(null);
      this.first.set(0);
    });
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.first.set(0));
    // Asking for someone else needs finanzas.gasto.consultar; the names come from Accesos.
    if (this.session.can('finanzas.gasto.consultar') && this.session.can('accesos.usuario.consultar')) {
      allMembers(this.users).pipe(takeUntilDestroyed()).subscribe({
        next: users => this.employees.set(users.filter(u => u.activo).map(u => ({ value: u.usuarioId, label: u.nombre || u.usuario }))),
        error: () => this.employees.set([]),
      });
    }
  }

  stateText(state: State): string {
    return { ...this.ui.ADVANCE_STATES, ...this.ui.REPORT_STATES }[state];
  }

  severity(state: State) { return this.ui.SEVERITY[state]; }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  openAdvance(): void {
    this.command.clear();
    this.funds.loadRegisters();
    this.visible.set(true);
  }

  request(values: DataValues): void {
    const body = {
      empleadoId: (values['empleadoId'] as number | null) ?? null, sucursalId: (values['sucursalId'] as number | null) ?? null,
      importe: values['importe'] as number, motivo: values['motivo'] as string,
    };
    this.command.run(this.api.pedirAnticipo(body, this.submission.keyFor(body)), this.ui.DONE, advance => {
      this.submission.reset();
      this.visible.set(false);
      void this.router.navigate(['/finanzas/gastos/anticipos', advance.id]);
    });
  }
}
