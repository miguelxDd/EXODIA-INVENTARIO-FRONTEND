import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Observable, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { CIERRE_UI, CONTA_UI, LIBROS_UI, PARTIDAS_UI } from '@core/constants';
import { Auxiliar, FotoCierre, MovimientoHistorial, Periodo, ValidacionCierre } from '@core/models';
import { ContabilidadService, PasoPeriodo, SessionService } from '@core/services';
import { formatDayTime } from '@core/utils/format-date';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { downloadBlob } from '@shared/utils/download-blob';
import { command, resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { CONTA_STYLES } from '../conta-styles';

interface Cierre {
  periodo: Periodo;
  validacion: ValidacionCierre;
  historial: MovimientoHistorial[];
  fotos: FotoCierre[];
}

@Component({
  selector: 'app-cierre-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, ProgressSpinnerModule, SelectModule, TableModule, TagModule, ToastModule, FormFieldComponent, LoadErrorComponent,
    UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ state.data() ? ui.TITLE(state.data()!.periodo.numero) : missing() ? ui.MISSING_TITLE : ui.PENDING_TITLE }}
          @if (state.data(); as c) { <p-tag [value]="books.PERIOD_STATES[c.periodo.estado]" [severity]="books.PERIOD_SEVERITY[c.periodo.estado]" /> }
        </h1>
        @if (state.data(); as c) { <p>{{ c.periodo.inicio | isoDate }} – {{ c.periodo.fin | isoDate }}</p> }
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/contabilidad/libros" />
    </div>

    @if (state.error()) { <app-load-error [message]="state.error()!" (retry)="load()" /> }
    @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }

    @if (state.loading() && !state.data()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (state.data(); as c) {
      <section class="surface-panel">
        <div class="page-toolbar">
          @if (c.periodo.estado === 'ABIERTO') {
            <p-button appRequiereDeshabilitar="contabilidad.periodo.cerrar" [label]="ui.PRECLOSE" icon="pi pi-hourglass" severity="secondary"
              [outlined]="true" (onClick)="ask('precierre')" />
          }
          @if (c.periodo.estado !== 'CERRADO') {
            <p-button appRequiereDeshabilitar="contabilidad.periodo.cerrar" [label]="ui.CLOSE" icon="pi pi-lock" (onClick)="ask('cerrar')" />
          }
          @if (c.periodo.estado !== 'ABIERTO' && !closedByMe()) {
            <p-button appRequiereDeshabilitar="contabilidad.periodo.reabrir" [label]="ui.REOPEN" icon="pi pi-lock-open" severity="warn"
              [outlined]="true" (onClick)="ask('reabrir')" />
          }
        </div>
        @if (c.periodo.estado === 'CERRADO' && closedByMe()) { <p-message severity="info" [text]="ui.OWN_REOPEN" /> }
      </section>

      <section class="surface-panel" aria-labelledby="control">
        <h2 id="control">{{ ui.CHECKLIST }}</h2>
        <p-message [severity]="c.validacion.puedeCerrar ? 'success' : 'warn'" [text]="c.validacion.puedeCerrar ? ui.READY : ui.NOT_READY" />
        <ul>
          @for (point of c.validacion.puntos; track point.codigo) {
            <li><p-tag [value]="point.cumple ? ui.MET : ui.PENDING" [severity]="point.cumple ? 'success' : 'warn'" />
              <strong>{{ pointName(point.codigo) }}:</strong> {{ point.detalle }}</li>
          }
        </ul>
      </section>

      <section class="surface-panel" aria-labelledby="puntos">
        <h2 id="puntos">{{ ui.CHECKPOINTS }}</h2>
        @if (c.periodo.estado !== 'CERRADO') {
          <form *appRequiere="'contabilidad.periodo.cerrar'" class="form" [formGroup]="checkpoint" (ngSubmit)="takeCheckpoint()">
            <div class="form-grid form-grid--3">
              <app-form-field [error]="acting.of('auxiliar')" [label]="ui.AUXILIARY" for="auxiliar" [control]="checkpoint.controls.auxiliar">
                <p-select inputId="auxiliar" [ariaLabel]="ui.AUXILIARY" formControlName="auxiliar" [options]="auxiliaries" optionLabel="label" optionValue="value" />
              </app-form-field>
              <app-form-field [error]="acting.of('saldoDeclarado')" [label]="ui.DECLARED" for="declarado" [hint]="ui.DECLARED_HELP">
                <p-inputNumber inputId="declarado" formControlName="saldoDeclarado" mode="currency" currency="USD" locale="en-US" />
              </app-form-field>
              <app-form-field [error]="acting.of('justificacion')" [label]="ui.JUSTIFICATION" for="justificacion">
                <input pInputText id="justificacion" formControlName="justificacion" maxlength="500" />
              </app-form-field>
            </div>
            <div><p-button type="submit" [label]="ui.TAKE" icon="pi pi-camera" severity="secondary" [outlined]="true" [loading]="acting.busy()" /></div>
          </form>
        }
        <p-table [value]="c.validacion.checkpoints" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.AUXILIARY }}</th><th class="num">{{ ui.AUX_BALANCE }}</th><th class="num">{{ ui.LEDGER_BALANCE }}</th>
              <th class="num">{{ ui.DIFFERENCE }}</th><th>{{ common.STATE }}</th><th>{{ ui.TAKEN_BY }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ auxiliaryName(row.auxiliar) }} @if (row.justificacion) { <span class="muted block">{{ row.justificacion }}</span> }</td>
              <td class="num">{{ row.saldoAuxiliar | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ row.saldoMayor | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td class="num">{{ row.diferencia | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td><p-tag [value]="row.vigente ? ui.CURRENT : ui.STALE" [severity]="row.vigente ? 'success' : 'warn'" /></td>
              <td><app-usuario-nombre [id]="row.tomadoPor" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY_CHECKPOINTS }}</td></tr></ng-template>
        </p-table>
      </section>

      <section class="surface-panel" aria-labelledby="fotos">
        <h2 id="fotos">{{ ui.SNAPSHOTS }}</h2>
        @for (photo of c.fotos; track photo.id) {
          <article class="facts">
            <div><dt>{{ ui.SNAPSHOT(photo.revision) }}</dt><dd>{{ dayTime(photo.cerradoEn) }}</dd></div>
            <div><dt>{{ ui.CLOSED_BY }}</dt><dd><app-usuario-nombre [id]="photo.cerradoPor" /></dd></div>
            <div><dt>{{ ui.FINGERPRINT }}</dt><dd><code>{{ photo.huella.slice(0, 16) }}</code></dd></div>
            @if (photo.reabiertoEn) {
              <div><dt>{{ ui.REOPENED_BY }}</dt><dd><app-usuario-nombre [id]="photo.reabiertoPor" /> · {{ photo.motivoReapertura }}</dd></div>
            }
            <div><p-button [label]="ui.DOWNLOAD" icon="pi pi-download" severity="secondary" [text]="true" (onClick)="download(photo)" /></div>
          </article>
        } @empty { <p class="empty-msg">{{ ui.EMPTY_SNAPSHOTS }}</p> }
      </section>

      <section class="surface-panel" aria-labelledby="historial">
        <h2 id="historial">{{ partidas.HISTORY }}</h2>
        <ul>
          @for (move of c.historial; track $index) {
            <li>{{ dayTime(move.en) }} · {{ partidas.MOVEMENTS[move.accion] ?? move.accion }} · <app-usuario-nombre [id]="move.usuarioId" />
              @if (move.motivo) { <span class="muted">({{ move.motivo }})</span> }</li>
          }
        </ul>
      </section>
    }

    <p-dialog [header]="heading()" [visible]="step() !== null" (visibleChange)="step.set(null)" [modal]="true" styleClass="dialog-sm">
      <form class="form" (submit)="$event.preventDefault(); confirm()">
        <p>{{ step() ? ui.REASON_HELP[step()!] : '' }}</p>
        @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }
        <app-form-field [error]="acting.of('motivo')" [label]="common.REASON" for="motivo" [control]="reason">
          <input pInputText id="motivo" [formControl]="reason" maxlength="250" />
        </app-form-field>
        <button type="submit" class="sr-only">{{ heading() }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="step.set(null)" />
        <p-button [label]="heading()" [loading]="acting.busy()" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: CONTA_STYLES,
})
export class CierrePageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(MessageService);
  private readonly route = inject(ActivatedRoute).snapshot;
  private readonly id = Number(this.route.paramMap.get('id'));
  private readonly bookId = Number(this.route.queryParamMap.get('libro'));

  readonly ui = CIERRE_UI;
  readonly common = CONTA_UI;
  readonly books = LIBROS_UI;
  readonly partidas = PARTIDAS_UI;
  readonly dayTime = formatDayTime;
  readonly auxiliaries = Object.entries(CONTA_UI.AUXILIARIES).map(([value, label]) => ({ value, label }));
  readonly state = resource<Cierre>();
  readonly missing = signal(false);
  readonly step = signal<PasoPeriodo | null>(null);
  readonly reason = new FormControl('', { nonNullable: true });
  readonly checkpoint = new FormGroup({
    auxiliar: new FormControl<Auxiliar | null>(null, Validators.required),
    saldoDeclarado: new FormControl<number | null>(null),
    justificacion: new FormControl('', { nonNullable: true }),
  });
  readonly closedByMe = computed(() => {
    const last = this.state.data()?.fotos.find(f => !f.reabiertoEn);
    return !!last && !this.session.sinSegundaFirma() && last.cerradoPor === this.session.userId();
  });
  readonly heading = computed(() => {
    const step = this.step();
    return step === 'precierre' ? this.ui.PRECLOSE : step === 'reabrir' ? this.ui.REOPEN : this.ui.CLOSE;
  });

  readonly acting = command(['auxiliar', 'saldoDeclarado', 'justificacion', 'motivo'], [this.checkpoint, this.reason]);

  constructor() {
    this.load();
  }

  pointName(code: string): string {
    if (code.startsWith('AUXILIAR_')) return this.auxiliaryName(code.slice(9) as Auxiliar);
    if (code.startsWith('CUENTA_TRANSITORIA_')) return CIERRE_UI.TRANSIT(code.slice(19));
    return CIERRE_UI.POINTS[code] ?? code;
  }

  auxiliaryName(aux: Auxiliar): string {
    return CONTA_UI.AUXILIARIES[aux];
  }

  load(): void {
    this.missing.set(false);
    this.state.load(this.period().pipe(switchMap(periodo => forkJoin({
      periodo: of(periodo),
      validacion: this.api.validarCierre(this.id),
      historial: this.api.historialPeriodo(this.id),
      fotos: this.session.can('contabilidad.reporte.consultar') ? this.api.cierres(this.id) : of([]),
    }))));
  }

  // Resolved first, so that an unknown period asks nothing else about it.
  private period(): Observable<Periodo> {
    if (!Number.isInteger(this.id) || this.id < 1) return this.notFound();
    // A link without ?libro reads the main book.
    const book = this.bookId ? of(this.bookId)
      : this.api.libros().pipe(map(books => (books.find(b => b.principal) ?? books[0])?.id ?? 0));
    return book.pipe(
      switchMap(id => this.api.periodos(id)),
      switchMap(periods => {
        const period = periods.find(p => p.id === this.id);
        return period ? of(period) : this.notFound();
      }),
    );
  }

  private notFound(): Observable<never> {
    this.missing.set(true);
    return throwError(() => ({ status: 404, error: { mensaje: CIERRE_UI.NOT_FOUND } }));
  }

  takeCheckpoint(): void {
    if (this.checkpoint.invalid) return this.checkpoint.markAllAsTouched();
    const { auxiliar, saldoDeclarado, justificacion } = this.checkpoint.getRawValue();
    this.acting.run(this.api.checkpoint(this.id, auxiliar!, saldoDeclarado, justificacion.trim() || null), () => {
      this.checkpoint.reset();
      this.load();
    });
  }

  ask(step: PasoPeriodo): void {
    this.acting.reset();
    this.reason.reset();
    // Only reopening a period requires a reason.
    this.reason.setValidators(step === 'reabrir' ? [Validators.required] : []);
    this.reason.updateValueAndValidity();
    this.step.set(step);
  }

  confirm(): void {
    if (this.reason.invalid) return this.reason.markAsTouched();
    const step = this.step()!;
    this.acting.run(this.api.pasoPeriodo(this.id, step, this.state.data()!.periodo.version, this.reason.value.trim() || null), () => {
      this.step.set(null);
      this.toast.add({ severity: 'success', summary: this.ui.DONE[step] });
      this.load();
    });
  }

  download(photo: FotoCierre): void {
    downloadBlob(new Blob([photo.foto], { type: 'application/json' }), `cierre-${photo.revision}.json`);
  }
}
