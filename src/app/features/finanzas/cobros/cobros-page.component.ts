import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { COBRAR_UI, COBROS_UI, PAGOS_UI } from '@core/constants';
import { EstadoCobro, FormaPago, NotaCliente } from '@core/models';
import { CuentaPorCobrarService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { refundFields, refundRequest } from './reintegro-fields';

@Component({
  selector: 'app-cobros-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, SelectButtonModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, TerceroPickerComponent, RequiereDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button *appRequiere="'finanzas.cobro.registrar'" [label]="ui.NEW" icon="pi pi-plus" routerLink="/finanzas/cobros/nuevo" />
    </div>
    <div class="surface-panel">
      <div class="page-toolbar">
        <p-selectbutton [options]="$any(ui.VIEWS)" [formControl]="view" optionLabel="label" optionValue="value" [allowEmpty]="false" />
        @if (canPickClient()) {
          <app-tercero-picker [formControl]="client" partyRole="CLIENTE" [placeholder]="clientFilter" />
        }
      </div>

      @if (error()) {
        <app-load-error [message]="error()" (retry)="reload()" />
      } @else if (showing() === 'cobros') {
        <p-table [value]="payments()" [loading]="list.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.CLIENT }}</th><th>{{ ui.METHOD }}</th>
              <th class="num">{{ ui.AMOUNT }}</th><th class="num">{{ ui.AVAILABLE }}</th><th>{{ ui.STATE }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/cobros', row.id]">{{ row.numero }}</a></td>
              <td>{{ row.fecha | isoDay }}</td>
              <td>{{ row.clienteCodigo }} · {{ row.clienteNombre }}</td>
              <td>{{ methods[method(row.formaPago)] }}</td>
              <td class="num">{{ row.importe | usd }}</td>
              <td class="num">{{ row.disponible | usd }}</td>
              <td><p-tag [value]="ui.STATES[state(row.estado)]" [severity]="ui.SEVERITY[state(row.estado)]" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="7" class="empty">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      } @else {
        <p-table [value]="creditNotes()" [loading]="notes.isLoading()" [lazy]="true" (onLazyLoad)="page($event)"
          [paginator]="total() > size" [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm"
          [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.NOTE }}</th><th>{{ ui.DATE }}</th><th>{{ ui.CLIENT }}</th><th class="num">{{ ui.AMOUNT }}</th>
              <th class="num">{{ ui.APPLIED }}</th><th class="num">{{ ui.REFUNDED }}</th><th class="num">{{ ui.AVAILABLE }}</th>
              <th>{{ ui.STATE }}</th><th></th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td class="wrap">{{ row.numeroDocumento }}<span class="muted">{{ row.referencia }}</span></td>
              <td>{{ row.fecha | isoDay }}</td>
              <td>{{ row.clienteCodigo }} · {{ row.clienteNombre }}</td>
              <td class="num">{{ row.importe | usd }}</td>
              <td class="num">{{ row.aplicado | usd }}</td>
              <td class="num">{{ row.reintegrado | usd }}</td>
              <td class="num">{{ row.disponible | usd }}</td>
              <td>{{ row.anulada ? ui.ANNULLED : ui.VALID }}</td>
              <td>
                @if (!row.anulada && row.disponible > 0) {
                  <div class="cell-actions">
                    <p-button *appRequiere="'finanzas.cobro.registrar'" [label]="ui.APPLY" size="small" [text]="true"
                      (onClick)="openNote('apply', row)" />
                    <p-button *appRequiere="'finanzas.reintegro.registrar'" [label]="ui.REFUND" size="small" [text]="true"
                      (onClick)="openNote('refund', row)" />
                  </div>
                }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="9" class="empty">{{ ui.EMPTY_NOTES }}</td></tr></ng-template>
        </p-table>
      }

    </div>
    @if (selected(); as note) {
      <app-data-dialog [(visible)]="visible"
        [heading]="kind() === 'apply' ? ui.APPLY_TITLE(note.numeroDocumento) : ui.REFUND_TITLE(note.numeroDocumento)"
        [help]="kind() === 'apply' ? ui.APPLY_HELP((note.disponible | usd)) : ui.REFUND_HELP((note.disponible | usd))"
        [confirmLabel]="kind() === 'apply' ? ui.APPLY : ui.REFUND" [fields]="fields()" [busy]="command.busy()"
        [error]="command.error() || funds.error()" [fieldErrors]="command.fieldErrors()" (confirmed)="confirm($event)" />
    }
  `,
})
export class CobrosPageComponent {
  private readonly api = inject(CuentaPorCobrarService);
  private readonly session = inject(SessionService);
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = COBROS_UI;
  readonly clientFilter = COBRAR_UI.CLIENT_FILTER;
  readonly methods = PAGOS_UI.METHOD_LABELS;
  readonly command = injectCommand();
  readonly size = 20;
  readonly view = new FormControl<'cobros' | 'notas'>('cobros', { nonNullable: true });
  readonly client = new FormControl<number | null>(null);
  readonly first = signal(0);
  readonly showing = toSignal(this.view.valueChanges, { initialValue: this.view.value });
  readonly canPickClient = computed(() => this.session.can('catalogo.tercero.consultar'));
  private readonly clientId = toSignal(this.client.valueChanges, { initialValue: null });

  readonly list = rxResource({
    params: () => this.showing() === 'cobros' ? { client: this.clientId(), page: this.first() / this.size } : undefined,
    stream: ({ params }) => this.api.cobros(params.client, params.page, this.size),
  });
  readonly notes = rxResource({
    params: () => this.showing() === 'notas' ? { client: this.clientId(), page: this.first() / this.size } : undefined,
    stream: ({ params }) => this.api.notas(params.client, params.page, this.size),
  });
  readonly payments = computed(() => this.list.hasValue() ? this.list.value().contenido : []);
  readonly creditNotes = computed(() => this.notes.hasValue() ? this.notes.value().contenido : []);
  private readonly paymentTotal = computed(() => this.list.hasValue() ? this.list.value().total : 0);
  private readonly noteTotal = computed(() => this.notes.hasValue() ? this.notes.value().total : 0);
  readonly total = computed(() => this.showing() === 'cobros' ? this.paymentTotal() : this.noteTotal());
  readonly error = computed(() => resourceError(this.showing() === 'cobros' ? this.list : this.notes, COBRAR_UI.LOAD_ERROR));

  readonly visible = signal(false);
  readonly kind = signal<'apply' | 'refund'>('apply');
  readonly selected = signal<NotaCliente | null>(null);
  private readonly invoices = rxResource({
    params: () => this.kind() === 'apply' ? this.selected()?.clienteId : undefined,
    stream: ({ params }) => this.api.listar({ clienteId: params, conSaldo: true }, 0, 100),
  });
  readonly fields = computed<DataField[]>(() => {
    const note = this.selected();
    if (!note) return [];
    if (this.kind() === 'refund') return refundFields(this.funds, note.disponible);
    const options = this.invoices.hasValue() ? this.invoices.value().contenido.map(d =>
      ({ value: d.id, label: this.ui.DOCUMENT_OPTION(d.referencia, d.saldo.toFixed(2)) })) : [];
    return [
      { key: 'documentoId', label: this.ui.DOCUMENT, type: 'select', required: true, options },
      { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01, max: note.disponible },
    ];
  });

  constructor() {
    for (const control of [this.view, this.client] as FormControl<unknown>[]) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.first.set(0));
    }
  }

  state(value: unknown): EstadoCobro { return value as EstadoCobro; }

  method(value: unknown): FormaPago { return value as FormaPago; }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  reload(): void {
    this.list.reload();
    this.notes.reload();
  }

  openNote(kind: 'apply' | 'refund', note: NotaCliente): void {
    this.kind.set(kind);
    this.selected.set(note);
    this.command.clear();
    if (kind === 'refund') {
      this.funds.loadAccounts();
      this.funds.loadRegisters();
    }
    this.visible.set(true);
  }

  confirm(values: DataValues): void {
    const note = this.selected()!;
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.notes.reload();
    };
    const key = this.submission.keyFor([note.id, this.kind(), values]);
    if (this.kind() === 'apply') {
      this.command.run(this.api.aplicarNota(note.id,
        [{ documentoId: values['documentoId'] as number, importe: values['importe'] as number }], key), this.ui.APPLIED_OK, done);
    } else {
      this.command.run(this.api.reintegrarNota(note.id, refundRequest(values), key), this.ui.REFUNDED_OK, done);
    }
  }
}
