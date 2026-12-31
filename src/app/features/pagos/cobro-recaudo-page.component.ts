import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Observable } from 'rxjs';
import { RECAUDACION_UI } from '@core/constants';
import { RecaudacionService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

type Action = 'charge' | 'refund';

@Component({
  selector: 'app-cobro-recaudo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [IsoDatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ intent()?.numero ?? ui.INTENTS.TITLE }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/pagos/cobros" />
    </div>
    @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (intent(); as i) {
      <div class="surface-panel">
        <dl class="facts">
          <div><dt>{{ ui.STATE }}</dt><dd><p-tag [value]="ui.INTENTS.STATES[i.estado]" /></dd></div>
          <div><dt>{{ ui.INTENTS.METHOD }}</dt><dd>{{ ui.METHODS[i.medio] }}</dd></div>
          <div><dt>{{ ui.AMOUNT }}</dt><dd>{{ i.importe | usd }}</dd></div>
          <div><dt>{{ ui.INTENTS.REFERENCE }}</dt><dd>{{ i.referencia }}</dd></div>
          @if (i.cliente) { <div><dt>{{ ui.INTENTS.CUSTOMER }}</dt><dd>{{ i.cliente }}</dd></div> }
          <div><dt>{{ ui.INTENTS.CAPTURED }}</dt><dd>{{ i.capturado | usd }}</dd></div>
          <div><dt>{{ ui.INTENTS.REFUNDED }}</dt><dd>{{ i.reembolsado | usd }}</dd></div>
          <div><dt>{{ ui.INTENTS.DISPUTED }}</dt><dd>{{ i.contracargado | usd }}</dd></div>
        </dl>
        <div class="actions">
          @if (i.estado === 'CREADA' || i.estado === 'RECHAZADA') {
            <p-button appRequiereDeshabilitar="pagos.intencion.cobrar" [label]="ui.INTENTS.CHARGE" icon="pi pi-credit-card"
              [loading]="command.busy()" (onClick)="charge()" />
            <p-button appRequiereDeshabilitar="pagos.intencion.cobrar" [label]="ui.INTENTS.CANCEL" icon="pi pi-times" severity="danger"
              [outlined]="true" (onClick)="cancel()" />
          }
          @if (i.estado === 'PENDIENTE' || i.estado === 'DESCONOCIDA') {
            <p-button appRequiereDeshabilitar="pagos.intencion.cobrar" [label]="ui.CHECK" icon="pi pi-sync" [loading]="command.busy()"
              (onClick)="check()" />
          }
          @if (refundable() > 0) {
            <p-button appRequiereDeshabilitar="pagos.reembolso.registrar" [label]="ui.INTENTS.REFUND" icon="pi pi-replay"
              severity="secondary" [outlined]="true" (onClick)="open('refund')" />
          }
        </div>
      </div>
      <section class="surface-panel" aria-labelledby="intentos">
        <h2 id="intentos">{{ ui.INTENTS.ATTEMPTS }}</h2>
        <p-table [value]="i.intentos" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.NUMBER }}</th><th>{{ ui.STATE }}</th><th>{{ ui.REASON }}</th></tr></ng-template>
          <ng-template #body let-row><tr><td>{{ row.numero }}</td><td>{{ text(ui.INTENTS.ATTEMPT_STATES, row.estado) }}</td><td class="wrap">{{ row.motivo ?? '—' }}</td></tr></ng-template>
          <ng-template #emptymessage><tr><td colspan="3" class="empty">{{ ui.INTENTS.NO_ATTEMPTS }}</td></tr></ng-template>
        </p-table>
      </section>
      <section class="surface-panel" aria-labelledby="operaciones">
        <h2 id="operaciones">{{ ui.INTENTS.OPERATIONS }}</h2>
        <p-table [value]="i.operaciones" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.DATE }}</th><th>{{ ui.TYPE }}</th><th class="num">{{ ui.AMOUNT }}</th>
            <th>{{ ui.INTENTS.TREASURY }}</th></tr></ng-template>
          <ng-template #body let-row>
            <tr><td>{{ row.fecha | isoDate }}</td><td>{{ text(ui.INTENTS.OPERATION_TYPES, row.tipo) }}</td><td class="num">{{ row.importe | usd }}</td>
              <td class="wrap">{{ text(ui.INTENTS.TREASURY_STATES, row.tesoreria) }} <span class="muted">{{ row.errorTesoreria }}</span></td></tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.INTENTS.NO_OPERATIONS }}</td></tr></ng-template>
        </p-table>
      </section>
      <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="action() === 'refund' ? ui.SAVE : label()" [fields]="fields()" [busy]="command.busy()"
        [failure]="command.failure()" (confirmed)="confirm($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class CobroRecaudoPageComponent {
  private readonly api = inject(RecaudacionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  private readonly submission = new IdempotentSubmission();

  readonly ui = RECAUDACION_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly action = signal<Action>('charge');
  readonly resource = rxResource({ stream: () => this.api.intencion(this.id) });
  readonly intent = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly refundable = computed(() => {
    const i = this.intent();
    return i ? Math.round((i.capturado - i.reembolsado - i.contracargado) * 100) / 100 : 0;
  });
  readonly label = computed(() => this.action() === 'charge' ? this.ui.INTENTS.CHARGE : this.ui.INTENTS.REFUND);
  readonly fields = computed<DataField[]>(() => this.action() === 'charge'
    ? [{ key: 'token', label: this.ui.INTENTS.TOKEN, type: 'select', required: true, options: this.ui.INTENTS.TOKENS }]
    : [
      { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01, max: this.refundable() },
      { key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true, maxLength: 250 },
    ]);

  text(map: Readonly<Record<string, string>>, value: unknown): string {
    return map[value as string] ?? String(value);
  }

  open(action: Action): void {
    this.action.set(action);
    this.command.clear();
    this.visible.set(true);
  }

  charge(): void {
    if (this.intent()!.medio === 'TARJETA') this.open('charge');
    else this.send(this.api.procesar(this.id, null, this.submission.keyFor('transfer')));
  }

  check(): void { this.send(this.api.consultar(this.id)); }

  cancel(): void { this.send(this.api.cancelar(this.id)); }

  confirm(values: DataValues): void {
    const key = this.submission.keyFor([this.action(), values]);
    this.send(this.action() === 'charge' ? this.api.procesar(this.id, values['token'] as string, key)
      : this.api.pedirReembolso({ intencionId: this.id, importe: values['importe'], motivo: values['motivo'] }, key));
  }

  private send(request: Observable<unknown>): void {
    this.command.run(request, this.ui.DONE, () => {
      this.submission.reset();
      this.visible.set(false);
      this.resource.reload();
    });
  }
}
