import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { map } from 'rxjs';
import { CONTA_UI, PARTIDAS_UI } from '@core/constants';
import { Partida } from '@core/models';
import { ContabilidadService, PasoPartida, PasoPartidaConMotivo, SessionService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { formatDayTime } from '@core/utils/format-date';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { toIsoDate } from '../../compras/ordenes/orden-utils';
import { CONTA_STYLES } from '../conta-styles';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-partida-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, TableModule, TagModule, ToastModule, FormFieldComponent, LoadErrorComponent, MotivoDialogComponent,
    UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.DETAIL_TITLE(head()?.numero ?? ui.DRAFT_TITLE) }}
          @if (head(); as h) { <p-tag [value]="ui.STATES[h.estado]" [severity]="ui.SEVERITY[h.estado]" /> }
        </h1>
        <p>{{ head()?.concepto }}</p>
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/contabilidad/partidas" />
    </div>

    @if (entry.error()) { <app-load-error [message]="entry.error()!" (retry)="load()" /> }
    @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }

    @if (entry.loading() && !entry.data()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (entry.data(); as p) {
      <section class="surface-panel">
        <div class="page-toolbar">
          @if (can().edit) {
            <p-button *appRequiere="'contabilidad.partida.crear'" [label]="common.EDIT" icon="pi pi-pencil" severity="secondary"
              [outlined]="true" [routerLink]="['editar']" />
          }
          @if (can().submit) {
            <p-button *appRequiere="'contabilidad.partida.crear'" [label]="ui.SUBMIT" icon="pi pi-send" [loading]="acting.busy()"
              (onClick)="advance('solicitar-aprobacion')" />
          }
          @if (can().approve) {
            <p-button appRequiereDeshabilitar="contabilidad.partida.aprobar" [label]="ui.APPROVE" icon="pi pi-check" [loading]="acting.busy()"
              (onClick)="advance('aprobar')" />
            <p-button appRequiereDeshabilitar="contabilidad.partida.aprobar" [label]="ui.REJECT" icon="pi pi-times" severity="warn"
              [outlined]="true" (onClick)="reason.set('rechazar')" />
          }
          @if (can().post) {
            <p-button appRequiereDeshabilitar="contabilidad.partida.contabilizar" [label]="ui.POST" icon="pi pi-check-circle"
              [loading]="acting.busy()" (onClick)="advance('contabilizar')" />
          }
          @if (can().cancel) {
            <p-button *appRequiere="'contabilidad.partida.crear'" [label]="ui.CANCEL_ENTRY" icon="pi pi-ban" severity="danger"
              [outlined]="true" (onClick)="reason.set('cancelar')" />
          }
          @if (can().reverse) {
            <p-button appRequiereDeshabilitar="contabilidad.partida.revertir" [label]="ui.REVERSE" icon="pi pi-undo" severity="danger"
              [outlined]="true" (onClick)="openReverse()" />
          }
        </div>
        @if (can().ownApproval) { <p-message severity="info" [text]="ui.OWN_APPROVAL" /> }
        @if (can().ownReversal) { <p-message severity="info" [text]="ui.OWN_REVERSAL" /> }
        @if (p.motivo) { <p-message severity="warn" [text]="p.motivo" /> }

        <dl class="facts">
          <div><dt>{{ common.DATE }}</dt><dd>{{ p.cabecera.fechaContable | isoDate }}</dd></div>
          <div><dt>{{ ui.TYPE }}</dt><dd>{{ ui.TYPES[p.cabecera.tipo] }}</dd></div>
          <div><dt>{{ ui.ORIGIN }}</dt><dd>{{ ui.ORIGINS[p.cabecera.origen] }}</dd></div>
          @if (p.cabecera.referencia) { <div><dt>{{ ui.REFERENCE }}</dt><dd>{{ p.cabecera.referencia }}</dd></div> }
          @if (p.hecho?.documentoNumero) { <div><dt>{{ ui.DOCUMENT }}</dt><dd>{{ p.hecho!.documentoNumero }}</dd></div> }
          @if (p.creadoPor) { <div><dt>{{ ui.CREATED_BY }}</dt><dd><app-usuario-nombre [id]="p.creadoPor" /></dd></div> }
          @if (p.aprobadoPor) { <div><dt>{{ ui.APPROVED_BY }}</dt><dd><app-usuario-nombre [id]="p.aprobadoPor" /></dd></div> }
          @if (p.contabilizadoPor) { <div><dt>{{ ui.POSTED_BY }}</dt><dd><app-usuario-nombre [id]="p.contabilizadoPor" /></dd></div> }
        </dl>
        @if (p.cabecera.reversaDe) { <p><a [routerLink]="['/contabilidad/partidas', p.cabecera.reversaDe]">{{ ui.REVERSAL_OF }}</a></p> }
        @if (p.revertidaPor) { <p><a [routerLink]="['/contabilidad/partidas', p.revertidaPor]">{{ ui.REVERSED_BY_ENTRY }}</a></p> }
      </section>

      <section class="surface-panel">
        <p-table [value]="p.lineas" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.ACCOUNT }}</th><th>{{ ui.MEMO }}</th><th>{{ ui.THIRD_PARTY }}</th>
              <th class="num">{{ common.SIDES.DEBE }}</th><th class="num">{{ common.SIDES.HABER }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.cuentaCodigo }} · {{ row.cuentaNombre }}</td>
              <td>{{ row.glosa }}</td>
              <td>{{ row.terceroNombre }}</td>
              <td class="num">@if (row.sentido === 'DEBE') { {{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }} }</td>
              <td class="num">@if (row.sentido === 'HABER') { {{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }} }</td>
            </tr>
          </ng-template>
          <ng-template #footer>
            <tr><td colspan="3">{{ ui.AMOUNT }}</td>
              <td class="num">{{ p.cabecera.totalDebe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ p.cabecera.totalHaber | currency: 'USD' : 'symbol' : '1.2-2' }}</td></tr>
          </ng-template>
        </p-table>
      </section>

      <section class="surface-panel" aria-labelledby="historial">
        <h2 id="historial">{{ ui.HISTORY }}</h2>
        <ul>
          @for (move of history(); track $index) {
            <li>{{ move.at }} · {{ move.label }} · <app-usuario-nombre [id]="move.usuarioId" />
              @if (move.motivo) { <span class="muted">({{ move.motivo }})</span> }</li>
          }
        </ul>
      </section>

      <app-motivo-dialog [visible]="reason() !== null" (visibleChange)="reason.set(null)"
        [heading]="reason() === 'rechazar' ? ui.REJECT_TITLE : ui.CANCEL_TITLE"
        [help]="reason() === 'rechazar' ? ui.REJECT_HELP : ui.CANCEL_HELP"
        [confirmLabel]="reason() === 'rechazar' ? ui.REJECT : ui.CANCEL_ENTRY" [maxLength]="250" [busy]="acting.busy()"
        [error]="acting.error() ?? ''" (confirmed)="stop($event)" />

      <p-dialog [header]="ui.REVERSE_TITLE(p.cabecera.numero ?? '')" [(visible)]="reversing" [modal]="true" styleClass="dialog-sm">
        <form class="form" (submit)="$event.preventDefault(); reverse()">
          <p>{{ ui.REVERSE_HELP }}</p>
          @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }
          <app-form-field [error]="acting.of('fecha')" [label]="ui.REVERSE_DATE" for="fechaReversion" [control]="reverseDate">
            <input pInputText type="date" id="fechaReversion" [formControl]="reverseDate" />
          </app-form-field>
          <app-form-field [error]="acting.of('motivo')" [label]="common.REASON" for="motivoReversion" [control]="reverseReason">
            <input pInputText id="motivoReversion" [formControl]="reverseReason" maxlength="250" />
          </app-form-field>
          <button type="submit" class="sr-only">{{ ui.REVERSE }}</button>
        </form>
        <ng-template #footer>
          <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="reversing.set(false)" />
          <p-button [label]="ui.REVERSE" severity="danger" [loading]="acting.busy()" (onClick)="reverse()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: CONTA_STYLES,
})
export class PartidaDetailPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly submission = new IdempotentSubmission();
  private id = 0;

  readonly ui = PARTIDAS_UI;
  readonly common = CONTA_UI;
  readonly entry = resource<Partida>();
  readonly reason = signal<PasoPartidaConMotivo | null>(null);
  readonly reversing = signal(false);
  readonly reverseDate = new FormControl(toIsoDate(businessNow()), { nonNullable: true, validators: [Validators.required] });
  readonly reverseReason = new FormControl('', { nonNullable: true, validators: [Validators.required] });

  readonly head = computed(() => this.entry.data()?.cabecera);
  readonly history = computed(() => (this.entry.data()?.historial ?? []).map(m => ({
    ...m, at: formatDayTime(m.en), label: PARTIDAS_UI.MOVEMENTS[m.accion] ?? m.accion,
  })));

  readonly can = computed(() => {
    const entry = this.entry.data();
    const state = entry?.cabecera.estado;
    const user = this.session.userId();
    const separated = !this.session.sinSegundaFirma();
    const mine = separated && !!entry && entry.creadoPor === user;
    const sent = separated && !!entry?.historial.some(m => m.accion === 'SOLICITAR_APROBACION' && m.usuarioId === user);
    const pending = state === 'PENDIENTE_APROBACION';
    const editable = state === 'BORRADOR' || state === 'RECHAZADA';
    const reversible = state === 'CONTABILIZADA' && entry!.cabecera.tipo !== 'REVERSION' && !entry!.revertidaPor;
    return {
      edit: editable,
      submit: state === 'BORRADOR',
      approve: pending && !mine && !sent,
      ownApproval: pending && (mine || sent),
      post: state === 'APROBADA',
      cancel: editable || pending || state === 'APROBADA',
      reverse: reversible && !mine,
      ownReversal: reversible && mine,
    };
  });

  readonly acting = command(['fecha', 'motivo'], [this.reverseDate, this.reverseReason]);

  constructor() {
    // The component is reused when navigating to the reversal or the reversed entry.
    inject(ActivatedRoute).paramMap.pipe(map(p => Number(p.get('id'))), takeUntilDestroyed()).subscribe(id => {
      this.id = id;
      this.entry.data.set(null);
      this.load();
    });
  }

  load(): void {
    this.entry.load(this.api.partida(this.id));
  }

  advance(step: PasoPartida): void {
    this.acting.run(this.api.avanzarPartida(this.id, step, this.head()!.version), entry => this.done(entry, this.ui.DONE[step]),
      () => this.load());
  }

  stop(motivo: string): void {
    const step = this.reason()!;
    this.acting.run(this.api.detenerPartida(this.id, step, this.head()!.version, motivo), entry => {
      this.reason.set(null);
      this.done(entry, this.ui.DONE[step]);
    });
  }

  openReverse(): void {
    this.acting.reset();
    this.reverseReason.reset();
    this.reversing.set(true);
  }

  reverse(): void {
    if (this.reverseDate.invalid || this.reverseReason.invalid) {
      this.reverseDate.markAsTouched();
      this.reverseReason.markAsTouched();
      return;
    }
    const body = { id: this.id, fecha: this.reverseDate.value, motivo: this.reverseReason.value.trim() };
    this.acting.run(this.api.revertirPartida(body.id, body.fecha, body.motivo, this.submission.keyFor(body)), entry => {
      this.reversing.set(false);
      this.toast.add({ severity: 'success', summary: this.ui.DONE.revertir });
      void this.router.navigate(['/contabilidad/partidas', entry.cabecera.id]);
    });
  }

  private done(entry: Partida, summary: string): void {
    this.entry.data.set(entry);
    this.toast.add({ severity: 'success', summary });
  }
}
