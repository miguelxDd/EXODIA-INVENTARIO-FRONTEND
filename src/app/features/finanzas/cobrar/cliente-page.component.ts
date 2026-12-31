import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { catchError, forkJoin, of, switchMap, throwError } from 'rxjs';
import { COBRAR_UI, CREDITO_UI } from '@core/constants';
import { Autorizacion, EstadoCuentaCliente } from '@core/models';
import { CuentaPorCobrarService, SessionService, TerceroService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';

type Dialog = 'line' | 'authorize' | 'revoke';

@Component({
  selector: 'app-cliente-credito-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe, DatePipe, UsuarioNombreComponent],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.CLIENT_TITLE(name()) }}</h1></div>
      <p-button [label]="back" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/credito" />
    </div>
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (data(); as d) {
      <div class="actions surface-panel">
        <p-button appRequiereDeshabilitar="finanzas.credito.gestionar" [label]="ui.EDIT" icon="pi pi-pencil" (onClick)="open('line')" />
        <p-button appRequiereDeshabilitar="finanzas.credito.autorizar" [label]="ui.AUTHORIZE" icon="pi pi-check-circle"
          severity="secondary" [outlined]="true" (onClick)="open('authorize')" />
      </div>
      @if (d.credit.limite === 0) {
        <p-message severity="info" [text]="ui.NO_LINE" />
      } @else if (d.credit.permitido) {
        <p-message severity="success" [text]="ui.CAN_BUY" />
      }
      @if (d.credit.causas.length && d.credit.limite > 0) {
        <p-message severity="warn">
          {{ ui.CAUSES }}:
          <ul>@for (cause of d.credit.causas; track cause.codigo) { <li>{{ cause.mensaje }} ({{ cause.codigo }})</li> }</ul>
        </p-message>
      }
      <dl class="facts surface-panel">
        <div><dt>{{ ui.LIMIT }}</dt><dd>{{ d.credit.limite | usd }}</dd></div>
        <div><dt>{{ ui.DAYS }}</dt><dd>{{ d.credit.diasCredito }}</dd></div>
        <div><dt>{{ ui.RECEIVABLE }}</dt><dd>{{ d.credit.porCobrar | usd }}</dd></div>
        <div><dt>{{ ui.COMMITTED }}</dt><dd>{{ d.credit.comprometido | usd }}</dd></div>
        <div><dt>{{ ui.FAVOR }}</dt><dd>{{ d.credit.saldoAFavor | usd }}</dd></div>
        <div><dt>{{ ui.EXPOSURE }}</dt><dd>{{ d.credit.exposicion | usd }}</dd></div>
        <div><dt>{{ ui.AVAILABLE }}</dt><dd><strong>{{ d.credit.disponible | usd }}</strong></dd></div>
        <div><dt>{{ ui.OVERDUE }}</dt><dd>{{ d.credit.vencido | usd }}</dd></div>
        <div><dt>{{ ui.BLOCKED }}</dt><dd>{{ d.credit.bloqueado ? d.credit.bloqueoMotivo : ui.NOT_BLOCKED }}</dd></div>
      </dl>
      <section class="surface-panel" aria-labelledby="autorizaciones">
        <h2 id="autorizaciones">{{ ui.AUTHORIZATIONS }}</h2>
        <p class="muted">{{ ui.REVOKE_HELP }}</p>
        @if (authorizationsError()) {
          <app-load-error [message]="authorizationsError()" (retry)="authorizationsResource.reload()" />
        } @else {
          <p-table [value]="authorizations()" [loading]="authorizationsResource.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.REFERENCE }}</th><th class="num">{{ ui.MAX_AMOUNT }}</th><th>{{ ui.AUTHORIZED_BY }}</th><th>{{ ui.STATE }}</th>
                <th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td class="wrap">{{ row.referencia }} <span class="muted">{{ row.motivo }}</span></td>
                <td class="num">{{ row.importeMaximo | usd }}</td>
                <td><app-usuario-nombre [id]="row.autorizadoPor" /> <span class="muted">{{ row.autorizadoEn | date: 'dd/MM/yyyy HH:mm' }}</span></td>
                <td class="wrap">
                  <p-tag [value]="row.vigente ? ui.IN_FORCE : ui.REVOKED" [severity]="row.vigente ? 'success' : 'danger'" />
                  @if (row.revocadaEn) {
                    <span class="muted"><app-usuario-nombre [id]="row.revocadaPor" /> · {{ row.revocadaEn | date: 'dd/MM/yyyy HH:mm' }} · {{ row.motivoRevocacion }}</span>
                  }
                </td>
                <td><div class="cell-actions">
                  @if (row.vigente) {
                    <p-button appRequiereDeshabilitar="finanzas.credito.revocar" [label]="ui.REVOKE" size="small" severity="danger"
                      [outlined]="true" (onClick)="revoke(row)" />
                  }
                </div></td>
              </tr>
            </ng-template>
            <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.NO_AUTHORIZATIONS }}</td></tr></ng-template>
          </p-table>
        }
      </section>
      <section class="surface-panel" aria-labelledby="estado-cuenta">
        <h2 id="estado-cuenta">{{ ui.STATEMENT }}</h2>
        <p>{{ ui.CURRENT_BALANCE }}: <strong>{{ abs(d.statement.saldo) | usd }}</strong>
          @if (d.statement.saldo < 0) { <p-tag [value]="ui.IN_FAVOR" severity="success" /> }
        </p>
        <p-table [value]="d.statement.movimientos" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.DATE }}</th><th>{{ ui.MOVEMENT }}</th><th>{{ ui.NUMBER }}</th><th class="num">{{ ui.CHARGE }}</th>
              <th class="num">{{ ui.PAYMENT }}</th><th class="num">{{ ui.RUNNING }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.fecha | isoDay }}</td>
              <td>{{ kinds[row.tipo] || row.tipo }}</td>
              <td>
                @if (row.tipo === 'COBRO') { <a [routerLink]="['/finanzas/cobros', row.id]">{{ row.numero }}</a> }
                @else if (row.tipo === 'DOCUMENTO') { <a [routerLink]="['/finanzas/cuentas-por-cobrar', row.id]">{{ row.numero }}</a> }
                @else { {{ row.numero }} }
              </td>
              <td class="num">{{ row.cargo ? (row.cargo | usd) : '' }}</td>
              <td class="num">{{ row.abono ? (row.abono | usd) : '' }}</td>
              <td class="num">{{ row.saldo | usd }}</td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty">{{ ui.NO_MOVEMENTS }}</td></tr></ng-template>
        </p-table>
      </section>
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }

    <app-data-dialog [(visible)]="visible" [heading]="dialogText().heading" [help]="dialogText().help" [confirmLabel]="dialogText().confirm"
      [danger]="dialog() === 'revoke'" [fields]="fields()" [busy]="command.busy()" [failure]="command.failure()" [error]="command.error()" (confirmed)="confirm($event)" />
  `,
})
export class ClienteCreditoPageComponent {
  private readonly api = inject(CuentaPorCobrarService);
  private readonly parties = inject(TerceroService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute).snapshot;
  private readonly id = Number(this.route.paramMap.get('clienteId'));

  readonly ui = CREDITO_UI;
  readonly back = COBRAR_UI.BACK;
  readonly kinds = COBRAR_UI.KINDS;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly dialog = signal<Dialog>('line');

  private readonly target = signal<Autorizacion | null>(null);
  readonly authorizationsResource = rxResource({ stream: () => this.api.autorizaciones(this.id) });
  readonly authorizations = computed(() => this.authorizationsResource.hasValue() ? this.authorizationsResource.value() : []);
  readonly authorizationsError = computed(() => resourceError(this.authorizationsResource, this.ui.AUTHORIZATIONS_ERROR));
  readonly dialogText = computed(() => {
    const ui = this.ui;
    if (this.dialog() === 'line') return { heading: ui.EDIT_TITLE, help: '', confirm: ui.SAVE };
    if (this.dialog() === 'authorize') return { heading: ui.AUTHORIZE_TITLE, help: ui.AUTHORIZE_HELP, confirm: ui.AUTHORIZE };
    return { heading: ui.REVOKE_TITLE(this.target()?.referencia ?? ''), help: ui.REVOKE_HELP, confirm: ui.REVOKE };
  });
  readonly resource = rxResource({
    stream: () => forkJoin({ credit: this.api.credito(this.id), statement: this.statement() }).pipe(
      // Finanzas only knows clients with movements; Catálogo names the rest.
      switchMap(data => forkJoin({
        credit: of(data.credit),
        statement: of(data.statement),
        party: this.session.can('catalogo.tercero.consultar') ? this.parties.obtenerPorId(this.id) : of(null),
      })),
    ),
  });
  readonly data = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, COBRAR_UI.LOAD_ERROR));
  readonly client = computed(() => {
    const d = this.data();
    if (!d) return null;
    const codigo = d.party?.numDocumento ?? d.statement.codigo;
    const nombre = d.party?.nombre ?? d.statement.nombre;
    return codigo && nombre ? { id: this.id, codigo, nombre } : null;
  });
  readonly name = computed(() => {
    const c = this.client();
    return c ? `${c.codigo} · ${c.nombre}` : '';
  });
  readonly fields = computed<DataField[]>(() => {
    const credit = this.data()?.credit;
    if (this.dialog() === 'line') {
      return [
        { key: 'limite', label: this.ui.LIMIT, type: 'money', required: true, min: 0, value: credit?.limite },
        { key: 'dias', label: this.ui.DAYS, type: 'integer', required: true, min: 0, max: 365, value: credit?.diasCredito },
        { key: 'bloqueoMotivo', label: this.ui.BLOCK_REASON, type: 'textarea', value: credit?.bloqueoMotivo ?? '' },
      ];
    }
    if (this.dialog() === 'revoke') return [{ key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true, maxLength: 500 }];
    const query = this.route.queryParamMap;
    return [
      { key: 'referencia', label: this.ui.REFERENCE, type: 'text', required: true, maxLength: 40, pattern: /^[A-Za-z0-9._-]+$/,
        value: query.get('referencia') ?? '' },
      { key: 'importeMaximo', label: this.ui.MAX_AMOUNT, type: 'money', required: true, min: 0.01,
        value: Number(query.get('importe')) || null },
      { key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true },
    ];
  });

  // Finanzas answers 404 for a client that has never had a movement.
  private statement() {
    return this.api.estadoCuenta(this.id).pipe(catchError((error: { status?: number }) => error.status === 404
      ? of<EstadoCuentaCliente>({ clienteId: this.id, codigo: '', nombre: '', saldo: 0, movimientos: [] })
      : throwError(() => error)));
  }

  abs(value: number): number { return Math.abs(value); }

  open(dialog: Dialog): void {
    this.dialog.set(dialog);
    this.command.clear();
    this.visible.set(true);
  }

  revoke(authorization: Autorizacion): void {
    this.target.set(authorization);
    this.open('revoke');
  }

  confirm(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.resource.reload();
      this.authorizationsResource.reload();
    };
    if (this.dialog() === 'revoke') {
      this.command.run(this.api.revocarAutorizacion(this.target()!.id, values['motivo'] as string), this.ui.REVOKED_DONE, done);
      return;
    }
    if (this.dialog() === 'line') {
      this.command.run(this.api.guardarCredito(this.id, {
        limite: values['limite'] as number, dias: values['dias'] as number,
        bloqueoMotivo: values['bloqueoMotivo'] as string | null, version: this.data()?.credit.version ?? null,
      }), this.ui.SAVED, done);
      return;
    }
    const client = this.client();
    if (!client) return;
    const referencia = values['referencia'] as string;
    this.command.run(this.api.autorizar({
      clienteId: this.id, referencia, importeMaximo: values['importeMaximo'] as number, motivo: values['motivo'] as string, cliente: client,
    }), this.ui.AUTHORIZED(referencia), done);
  }
}
