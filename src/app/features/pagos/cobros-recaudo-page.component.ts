import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, of } from 'rxjs';
import { RECAUDACION_UI } from '@core/constants';
import { EstadoIntencion } from '@core/models';
import { CuentaPorCobrarService, RecaudacionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';

@Component({
  selector: 'app-cobros-recaudo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, SelectModule, TableModule, TagModule, DataDialogComponent,
    LoadErrorComponent, RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header">
      <div><h1>{{ ui.INTENTS.TITLE }}</h1><p>{{ ui.INTENTS.SUBTITLE }}</p></div>
      <p-button appRequiereDeshabilitar="pagos.intencion.cobrar" [label]="ui.INTENTS.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>
    <div class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="states" [formControl]="state" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.INTENTS.ALL_STATES" [ariaLabel]="ui.STATE" appendTo="body" />
      </div>
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.INTENTS.REFERENCE }}</th><th>{{ ui.INTENTS.METHOD }}</th>
              <th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/pagos/cobros', row.id]">{{ row.numero }}</a></td>
              <td class="wrap">{{ row.referencia }} <span class="muted">{{ row.cliente }}</span></td>
              <td>{{ method(row.medio) }}</td>
              <td class="num">{{ row.importe | usd }}</td>
              <td><p-tag [value]="stateName(row.estado)" [severity]="severity(row.estado)" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.INTENTS.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="ui.INTENTS.NEW" [confirmLabel]="ui.INTENTS.NEW" [fields]="fields()"
      [busy]="command.busy()" [failure]="command.failure()" [error]="funds.error()" (confirmed)="create($event)" />
  `,
})
export class CobrosRecaudoPageComponent {
  private readonly api = inject(RecaudacionService);
  private readonly receivables = inject(CuentaPorCobrarService);
  private readonly router = inject(Router);
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = RECAUDACION_UI;
  readonly size = 20;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly first = signal(0);
  readonly state = new FormControl<EstadoIntencion | null>(null);
  readonly states = Object.entries(RECAUDACION_UI.INTENTS.STATES).map(([value, label]) => ({ value, label }));
  private readonly stateValue = toSignal(this.state.valueChanges, { initialValue: null });
  readonly resource = rxResource({
    params: () => ({ state: this.stateValue(), page: this.first() / this.size }),
    stream: ({ params }) => this.api.intenciones(params.state, params.page, this.size),
  });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  // Choosing a receivable is optional; without permission to read them the field stays empty.
  private readonly documents = rxResource({
    params: () => this.visible() || undefined,
    stream: () => this.receivables.listar({ conSaldo: true }, 0, 100).pipe(catchError(() => of(null))),
  });
  private readonly accounts = rxResource({
    params: () => this.visible() || undefined,
    stream: () => this.api.cuentas().pipe(catchError(() => of([]))),
  });
  readonly fields = computed<DataField[]>(() => {
    const ui = this.ui.INTENTS;
    const documents = this.documents.hasValue() ? this.documents.value()?.contenido ?? [] : [];
    const accounts = this.accounts.hasValue() ? this.accounts.value() : [];
    return [
      { key: 'medio', label: ui.METHOD, type: 'select', required: true, value: 'TARJETA',
        options: Object.entries(this.ui.METHODS).map(([value, label]) => ({ value, label })) },
      { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01 },
      { key: 'referencia', label: ui.REFERENCE, type: 'text', required: true, maxLength: 40, pattern: /^[A-Za-z0-9._-]{1,40}$/,
        hint: ui.REFERENCE_HINT },
      { key: 'descripcion', label: ui.DESCRIPTION, type: 'text', required: true, maxLength: 200 },
      { key: 'documentoCxcId', label: ui.DOCUMENT, type: 'select',
        options: documents.map(d => ({ value: d.id, label: `${d.referencia} · ${d.clienteNombre}` })) },
      { key: 'cliente', label: ui.CUSTOMER, type: 'text', maxLength: 150 },
      { key: 'cuentaProveedorId', label: ui.ACCOUNT, type: 'select',
        options: accounts.filter(a => a.activa).map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` })) },
      { key: 'sucursalId', label: ui.BRANCH, type: 'select', options: this.funds.branches() },
    ];
  });

  method(value: unknown): string { return this.ui.METHODS[value as 'TARJETA']; }

  stateName(value: unknown): string { return this.ui.INTENTS.STATES[value as EstadoIntencion]; }

  severity(value: unknown) {
    if (value === 'CAPTURADA' || value === 'LIQUIDADA') return 'success' as const;
    return value === 'RECHAZADA' || value === 'CANCELADA' ? 'danger' as const : 'warn' as const;
  }

  constructor() {
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.first.set(0));
  }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  open(): void {
    this.command.clear();
    this.funds.loadRegisters();
    this.visible.set(true);
  }

  create(values: DataValues): void {
    const body = { ...values, origen: values['documentoCxcId'] ? 'CXC' : 'MANUAL' };
    this.command.run(this.api.crearIntencion(body, this.submission.keyFor(body)), this.ui.DONE, intent => {
      this.submission.reset();
      this.visible.set(false);
      void this.router.navigate(['/pagos/cobros', intent.id]);
    });
  }
}
