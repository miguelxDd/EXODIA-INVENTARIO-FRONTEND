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
import { CUADRE_UI } from '@core/constants';
import { DiferenciaCuadre, EstadoDiferenciaCuadre } from '@core/models';
import { CuadreService, DecisionDiferencia } from '@core/services/cuadre.service';
import { SessionService } from '@core/services/session.service';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

type Pending = { kind: 'reopen' } | { kind: Exclude<DecisionDiferencia, 'aprobar'>; id: number };

@Component({
  selector: 'app-cuadre-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ApprovalNoteComponent, IsoDatePipe, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ run()?.numero ?? ui.TITLE }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/tesoreria/cuadres" />
    </div>
    @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (run(); as r) {
      <div class="surface-panel">
        <dl class="facts">
          <div><dt>{{ ui.TYPE }}</dt><dd>{{ ui.TYPES[r.tipo] }}</dd></div>
          @if (r.desde) { <div><dt>{{ ui.RANGE }}</dt><dd>{{ r.desde | isoDate }} — {{ r.hasta | isoDate }}</dd></div> }
          <div><dt>{{ ui.STATE }}</dt><dd><p-tag [value]="ui.STATES[r.estado]" [severity]="r.estado === 'CERRADA' ? 'success' : 'warn'" /><app-approval-note [note]="r.notaAprobacion" /></dd></div>
          <div><dt>{{ ui.TOTAL_A }}</dt><dd>{{ r.totalA | usd }}</dd></div>
          <div><dt>{{ ui.TOTAL_B }}</dt><dd>{{ r.totalB | usd }}</dd></div>
        </dl>
        <div class="actions">
          @if (r.estado === 'EN_REVISION') {
            <p-button appRequiereDeshabilitar="tesoreria.cuadre.ejecutar" [label]="ui.RUN" icon="pi pi-sync" severity="secondary"
              [outlined]="true" [loading]="command.busy()" (onClick)="send(api.ejecutar(r.id))" />
            @if (r.puedeCerrar) {
              <p-button [label]="ui.CLOSE" icon="pi pi-lock" [loading]="command.busy()" (onClick)="send(api.cerrar(r.id))" />
            } @else if (r.ejecutadoPor === blockedAuthor()) {
              <span class="muted">{{ ui.OWN_RUN }}</span>
            }
          } @else {
            <p-button appRequiereDeshabilitar="tesoreria.cuadre.aprobar" [label]="ui.REOPEN" icon="pi pi-lock-open" severity="secondary"
              (onClick)="ask({ kind: 'reopen' })" />
          }
        </div>
      </div>
      <section class="surface-panel" aria-labelledby="diferencias">
        <h2 id="diferencias">{{ ui.DIFFERENCES }}</h2>
        <p-table [value]="r.diferencias" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.REFERENCE }}</th><th class="num">{{ ui.AMOUNT_A }}</th><th class="num">{{ ui.AMOUNT_B }}</th>
              <th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td class="wrap">{{ typeName(row.tipo) }} · {{ row.referencia }}
                @if (row.propuesta) { <span class="muted">{{ row.propuesta }}</span> }
                @if (row.justificacion) { <span class="muted">{{ row.justificacion }}</span> }</td>
              <td class="num">{{ row.importeA === null || row.importeA === undefined ? '—' : (row.importeA | usd) }}</td>
              <td class="num">{{ row.importeB === null || row.importeB === undefined ? '—' : (row.importeB | usd) }}</td>
              <td><p-tag [value]="stateName(row.estado)" /><app-approval-note [note]="row.notaAprobacion" /></td>
              <td><div class="cell-actions">
                @if (r.estado === 'EN_REVISION') {
                  @if (row.estado === 'ABIERTA') {
                    <p-button appRequiereDeshabilitar="tesoreria.cuadre.ejecutar" [label]="ui.PROPOSE" size="small" (onClick)="decide('proponer', row)" />
                    <p-button appRequiereDeshabilitar="tesoreria.cuadre.aprobar" [label]="ui.DEFER" size="small" severity="secondary"
                      [outlined]="true" (onClick)="decide('diferir', row)" />
                  } @else if (row.estado === 'PROPUESTA') {
                    @if (row.puedeAprobar) {
                      <p-button [label]="ui.APPROVE" size="small" (onClick)="approve(row)" />
                      <p-button [label]="ui.REJECT" size="small" severity="danger" [outlined]="true" (onClick)="decide('rechazar', row)" />
                    } @else if (row.propuestoPor === blockedAuthor()) {
                      <span class="muted">{{ ui.OWN }}</span>
                    }
                  }
                }
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.NO_DIFFERENCES }}</td></tr></ng-template>
        </p-table>
      </section>
      <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="label()" [fields]="fields" [busy]="command.busy()"
        [failure]="command.failure()" (confirmed)="confirm($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class CuadrePageComponent {
  readonly api = inject(CuadreService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  private readonly session = inject(SessionService);
  readonly ui = CUADRE_UI;
  /** Whose records this person cannot decide on; nobody's for an exempt administrator. */
  readonly blockedAuthor = computed(() => this.session.sinSegundaFirma() ? -1 : this.session.userId());
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly pending = signal<Pending>({ kind: 'reopen' });
  readonly fields: DataField[] = [{ key: 'motivo', label: CUADRE_UI.REASON, type: 'textarea', required: true, maxLength: 250 }];
  readonly resource = rxResource({ stream: () => this.api.obtener(this.id) });
  readonly run = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly label = computed(() => ({ reopen: this.ui.REOPEN, proponer: this.ui.PROPOSE, rechazar: this.ui.REJECT,
    diferir: this.ui.DEFER })[this.pending().kind]);

  typeName(value: string): string { return this.ui.DIFFERENCE_TYPES[value] ?? value; }

  stateName(value: unknown): string { return this.ui.DIFFERENCE_STATES[value as EstadoDiferenciaCuadre]; }

  ask(pending: Pending): void {
    this.pending.set(pending);
    this.command.clear();
    this.visible.set(true);
  }

  decide(kind: 'proponer' | 'rechazar' | 'diferir', row: DiferenciaCuadre): void {
    this.ask({ kind, id: row.id });
  }

  approve(row: DiferenciaCuadre): void {
    this.send(this.api.diferencia(row.id, 'aprobar'));
  }

  confirm(values: DataValues): void {
    const pending = this.pending();
    const reason = values['motivo'] as string;
    this.send(pending.kind === 'reopen' ? this.api.reabrir(this.id, reason) : this.api.diferencia(pending.id, pending.kind, reason));
  }

  send(request: Observable<unknown>): void {
    this.command.run(request, this.ui.DONE, () => {
      this.visible.set(false);
      this.resource.reload();
    });
  }
}
