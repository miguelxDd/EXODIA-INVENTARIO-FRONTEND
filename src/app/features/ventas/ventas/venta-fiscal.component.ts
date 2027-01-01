import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { DTE_STATUS_LABELS, DTE_STATUS_SEVERITY, TIPO_DOCUMENTO_LABELS, VENTAS_CORRECCION_UI, VENTAS_FISCAL_UI, VENTAS_INVALIDACION_UI, VENTAS_UI } from '@core/constants';
import { FiscalVenta, Venta } from '@core/models';
import { SessionService, VentaService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { Subscription } from 'rxjs';
import { VentaClienteFiscalDialogComponent } from './venta-cliente-fiscal-dialog.component';
import { VentaCorreccionDialogComponent } from './venta-correccion-dialog.component';
import { VentaInvalidacionDialogComponent } from './venta-invalidacion-dialog.component';
import { UiError, longDateTime, serverDetail } from './venta-utils';

/** Rechazo pendiente de una venta despachada, con sus envíos anteriores. */
@Component({
  selector: 'app-venta-fiscal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [ButtonModule, ConfirmDialogModule, MessageModule, TableModule, TagModule, RouterLink, CurrencyPipe, RequiereDirective,
    RequiereDeshabilitarDirective, VentaClienteFiscalDialogComponent, VentaCorreccionDialogComponent, VentaInvalidacionDialogComponent],
  template: `
    <p-confirmDialog />
    @if (loadError()) {
      <div class="row" role="alert">
        <p-message severity="warn" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    }
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (notice()) { <p-message severity="info" [text]="notice()!" role="status" /> }

    @if (openCorrection() || canCorrect()) {
      <div class="row">
        @if (openCorrection(); as c) {
          <p-message severity="warn" [text]="c.error || correctionUi.PENDING" role="status" />
          <p-button appRequiereDeshabilitar="ventas.fiscal.corregir" [label]="correctionUi.CONTINUE" icon="pi pi-play"
            [loading]="sending()" [disabled]="sending()" (onClick)="resume()" />
        } @else {
          <p-button *appRequiere="'ventas.fiscal.corregir'" [label]="correctionUi.OPEN" icon="pi pi-pencil" severity="secondary"
            [outlined]="true" (onClick)="correcting.set(true)" />
        }
      </div>
    }
    <app-venta-correccion-dialog [sale]="sale()" [(visible)]="correcting" (done)="corrected($event)" (stale)="stale.emit()" />

    @if (canInvalidate()) {
      <div><p-button *appRequiere="'ventas.fiscal.invalidar'" [label]="invalidationUi.OPEN" icon="pi pi-ban" severity="danger"
        [outlined]="true" (onClick)="invalidating.set(true)" /></div>
    }
    <app-venta-invalidacion-dialog [sale]="sale()" [(visible)]="invalidating" (done)="invalidated($event)" (stale)="stale.emit()" />

    @if (pending(); as p) {
      <div class="incident" role="alert">
        <p-message severity="error" [text]="p.motivo || ui.REJECTED" />
        <p class="row">
          <p-tag [value]="p.cause" severity="danger" />
          <span>{{ ui.COLUMNS.DEADLINE }} {{ p.deadline }}</span>
          @if (p.fueraDePlazo) { <p-tag [value]="ui.OVERDUE" severity="warn" /> }
        </p>
        @if (p.fueraDePlazo) { <small>{{ ui.OVERDUE_HINT }}</small> }
        <small class="muted">{{ p.causa === 'RECEPTOR' && canFixCustomer() ? ui.CORRECT_ADVICE : p.advice }}</small>
        <div class="row">
          @if (canReissue()) {
            <p-button appRequiereDeshabilitar="ventas.fiscal.reemitir" [label]="reissueLabel()" icon="pi pi-send"
              [loading]="sending()" [disabled]="sending()" (onClick)="ask()" />
          }
          @if (p.causa === 'RECEPTOR' && canEditCustomer()) {
            <a class="link" routerLink="/catalogo/terceros">{{ ui.EDIT_CUSTOMER }}</a>
          }
          @if (p.causa === 'RECEPTOR' && canFixCustomer()) {
            <p-button [label]="ui.CORRECT_CUSTOMER" icon="pi pi-user-edit" severity="secondary" [outlined]="true"
              (onClick)="fixingCustomer.set(true)" />
          }
        </div>
      </div>
    }

    @if (canFixCustomer()) {
      <app-venta-cliente-fiscal-dialog [customerId]="sale().clienteId" [(visible)]="fixingCustomer" (done)="customerFixed()" />
    }

    @if (corrections().length) {
      <h3>{{ correctionUi.HISTORY }}</h3>
      <p-table [value]="corrections()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ correctionUi.COLUMNS.DATE }}</th>
            <th>{{ correctionUi.COLUMNS.DOCUMENT }}</th>
            <th>{{ correctionUi.COLUMNS.BEFORE }}</th>
            <th>{{ correctionUi.COLUMNS.AFTER }}</th>
            <th>{{ correctionUi.COLUMNS.REASON }}</th>
            <th>{{ correctionUi.COLUMNS.STATE }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.date }}</td>
            <td>{{ row.document }}</td>
            <td>{{ row.totalAnterior | currency:'USD' }}</td>
            <td>{{ row.totalNuevo | currency:'USD' }}</td>
            <td>{{ row.motivo }}</td>
            <td>{{ row.state }}</td>
          </tr>
        </ng-template>
      </p-table>
    }

    @if (history().length) {
      <h3>{{ ui.HISTORY }}</h3>
      <p-table [value]="history()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.ATTEMPT }}</th>
            <th>{{ ui.COLUMNS.DATE }}</th>
            <th>{{ ui.COLUMNS.NUMBER }}</th>
            <th>{{ ui.COLUMNS.STATE }}</th>
            <th>{{ ui.COLUMNS.REASON }}</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.name }}</td>
            <td>{{ row.date }}</td>
            <td class="mono">{{ row.numeroControl }}</td>
            <td><p-tag [value]="row.label" [severity]="row.severity" /></td>
            <td>{{ row.observaciones || common.NO_VALUE }}</td>
          </tr>
        </ng-template>
      </p-table>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.75rem; margin-top: 1rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 0; }
    .incident { display: flex; flex-direction: column; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .mono { font-family: var(--p-font-family-mono, monospace); word-break: break-all; }
    .link { color: var(--p-primary-color); }
    h3 { margin: 0; font-size: 1rem; }
  `,
})
export class VentaFiscalComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmationService);

  readonly sale = input.required<Venta>();
  readonly changed = output<Venta>();
  /** La venta cambió en el servidor aunque la reemisión fallara. */
  readonly stale = output<void>();

  readonly ui = VENTAS_FISCAL_UI;
  readonly common = VENTAS_UI.COMMON;
  readonly data = signal<FiscalVenta | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly sending = signal(false);
  readonly correcting = signal(false);
  readonly correctionUi = VENTAS_CORRECCION_UI;

  readonly openCorrection = computed(() =>
    this.data()?.correcciones.find(c => c.estado === 'PENDIENTE' || c.estado === 'EMITIDA') ?? null);
  readonly canCorrect = computed(() => {
    const { estado, estadoDte } = this.sale();
    return estado === 'DESPACHADA' && estadoDte === 'RECHAZADO' || estado === 'FACTURADA' && estadoDte === 'TRANSMITIDO';
  });
  readonly corrections = computed(() => (this.data()?.correcciones ?? []).map(correction => ({
    ...correction,
    date: longDateTime(correction.solicitadaEn),
    document: correction.tipoAnterior === correction.tipoNuevo ? TIPO_DOCUMENTO_LABELS[correction.tipoNuevo]
      : `${TIPO_DOCUMENTO_LABELS[correction.tipoAnterior]} → ${TIPO_DOCUMENTO_LABELS[correction.tipoNuevo]}`,
    state: VENTAS_CORRECCION_UI.STATES[correction.estado],
  })));

  readonly invalidationUi = VENTAS_INVALIDACION_UI;
  readonly invalidating = signal(false);
  readonly canInvalidate = computed(() => this.sale().estado === 'FACTURADA' && this.sale().estadoDte === 'TRANSMITIDO'
    && !this.openCorrection() && this.data() !== null);
  private readonly invalid = computed(() => this.sale().estadoDte === 'INVALIDADO');
  readonly reissueLabel = computed(() => this.invalid() ? VENTAS_FISCAL_UI.REISSUE_INVALIDATED : VENTAS_FISCAL_UI.REISSUE);
  readonly canReissue = computed(() => {
    const { estado, estadoDte, totalPorFacturar } = this.sale();
    if (this.invalid()) return (estado === 'FACTURADA' || estado === 'DESPACHADA') && totalPorFacturar !== 0 && !this.openCorrection();
    return estado === 'DESPACHADA' && estadoDte === 'RECHAZADO';
  });
  readonly canEditCustomer = computed(() => this.session.can('catalogo.tercero.editar'));
  readonly canFixCustomer = computed(() => !this.canEditCustomer() && this.session.can('catalogo.tercero.corregir_fiscal'));
  readonly fixingCustomer = signal(false);
  readonly pending = computed(() => {
    const incident = this.data()?.incidencia;
    if (!incident || incident.estado === 'RESUELTA') return null;
    return {
      ...incident,
      cause: VENTAS_FISCAL_UI.CAUSES[incident.causa],
      advice: VENTAS_FISCAL_UI.ADVICE[incident.causa],
      deadline: longDateTime(incident.venceEn),
    };
  });
  readonly history = computed(() => {
    const data = this.data();
    // Un documento aceptado a la primera no necesita historial.
    if (!data?.incidencia) return [];
    return data.documentos.map(document => ({
      ...document,
      name: document.intento ? VENTAS_FISCAL_UI.CORRECTION(document.intento) : VENTAS_FISCAL_UI.FIRST_ATTEMPT,
      date: longDateTime(document.registradoEn),
      label: DTE_STATUS_LABELS[document.estado] ?? document.estado,
      severity: DTE_STATUS_SEVERITY[document.estado] ?? 'secondary',
    }));
  });

  private request?: Subscription;

  constructor() {
    effect(() => {
      this.sale();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.request = this.ventas.fiscal(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => this.data.set(data),
      error: (err: UiError) => this.loadError.set(err.status === 403
        ? forbiddenText(err, this.common.FORBIDDEN_HINT) : this.ui.DETAIL_ERROR),
    });
  }

  ask(): void {
    this.confirm.confirm({
      header: this.sale().numero,
      message: this.invalid() ? this.ui.REISSUE_INVALIDATED_CONFIRM : this.ui.REISSUE_CONFIRM,
      icon: 'pi pi-question-circle',
      acceptLabel: this.reissueLabel(),
      rejectLabel: this.common.CANCEL,
      accept: () => this.reissue(),
    });
  }

  customerFixed(): void {
    this.error.set(null);
    this.notice.set(this.ui.CUSTOMER_FIXED);
    if (this.canReissue() && this.session.can('ventas.fiscal.reemitir')) this.ask();
  }

  reissue(): void {
    this.sending.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.ventas.reemitir(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        this.sending.set(false);
        this.notice.set(sale.estado === 'FACTURADA' ? this.ui.DONE : this.ui.PENDING);
        this.changed.emit(sale);
      },
      error: (err: UiError) => {
        this.sending.set(false);
        this.error.set(this.message(err));
        this.stale.emit();
      },
    });
  }

  invalidated(sale: Venta): void {
    this.error.set(null);
    this.notice.set(this.invalidationUi.DONE);
    this.changed.emit(sale);
  }

  corrected(sale: Venta): void {
    this.error.set(null);
    this.notice.set(sale.estado === 'FACTURADA' ? this.correctionUi.DONE : this.ui.PENDING);
    this.changed.emit(sale);
  }

  resume(): void {
    this.sending.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.ventas.continuarCorreccion(this.sale().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        this.sending.set(false);
        this.changed.emit(sale);
      },
      error: (err: UiError) => {
        this.sending.set(false);
        this.error.set(this.message(err));
        this.stale.emit();
      },
    });
  }

  private message(err: UiError): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    if (err.status === 0 || err.status === 503 || err.status === 504) return this.ui.UNAVAILABLE;
    const detail = serverDetail(err);
    const base = err.status === 422 ? this.ui.REJECTED : this.ui.ERROR;
    return detail ? `${base} (${detail})` : base;
  }
}
