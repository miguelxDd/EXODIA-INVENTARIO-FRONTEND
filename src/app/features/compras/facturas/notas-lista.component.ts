import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { Observable, Subscription } from 'rxjs';
import { COMPRAS_UI, NOTA_UI } from '@core/constants';
import { NotaProveedor } from '@core/models';
import { NotaProveedorService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

/** Supplier notes of one invoice, or of a period. */
@Component({
  selector: 'app-notas-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule,
    TagModule, MotivoDialogComponent, TerceroLabelComponent, RequiereDirective],
  template: `
    <p-confirmDialog key="notas" />
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" /></div>
    } @else {
      @for (note of notes(); track note.id) {
        <article [attr.aria-label]="note.numero">
          <header>
            <strong>{{ note.numero }}</strong>
            <span>{{ ui.TYPES[note.tipo] }}</span>
            <p-tag [value]="ui.STATES[note.estado]" [severity]="ui.SEVERITY[note.estado]" />
            <strong class="amount">{{ note.total | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
          </header>
          <p>{{ note.numeroDocumento }} · {{ note.fechaEmision | isoDate }} · {{ note.motivo }}</p>
          @if (!facturaId()) {
            <p><app-tercero-label [id]="note.proveedorId" /> · <a [routerLink]="['/compras/facturas', note.facturaId]">{{ ui.INVOICE }}</a></p>
          }
          @if (note.tipo === '06' && note.estado === 'REGISTRADA') { <p class="muted">{{ ui.PENDING_DEBIT }}</p> }
          @if (note.motivoAnulacion) { <p class="muted">{{ note.motivoAnulacion }}</p> }
          <div class="buttons">
            @if (note.tipo === '06' && note.estado === 'REGISTRADA') {
              <p-button *appRequiere="'compras.factura.aprobar_diferencia'" [label]="ui.APPROVE" icon="pi pi-check" size="small"
                [ariaLabel]="ui.ARIA(ui.APPROVE, note.numero)" [loading]="acting()" (onClick)="confirmApprove(note)" />
            }
            @if (note.estado !== 'ANULADA') {
              <p-button *appRequiere="'compras.factura.registrar'" [label]="ui.VOID" icon="pi pi-ban" size="small" severity="secondary"
                [outlined]="true" [ariaLabel]="ui.ARIA(ui.VOID, note.numero)" (onClick)="voiding.set(note)" />
            }
          </div>
        </article>
      } @empty {
        @if (!error()) { <p class="muted">{{ facturaId() ? ui.EMPTY : ui.EMPTY_PERIOD }}</p> }
      }
    }
    @if (voiding(); as note) {
      <app-motivo-dialog [visible]="true" (visibleChange)="voiding.set(null)" [heading]="ui.ARIA(ui.VOID, note.numero)"
        [help]="ui.VOID_HELP" [confirmLabel]="ui.VOID" [maxLength]="500" [busy]="acting()" (confirmed)="voidNote(note, $event)" />
    }
  `,
  styles: `
    article { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; margin-bottom: 0.75rem; }
    header, .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .amount { margin-left: auto; }
    p { margin: 0.35rem 0; overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class NotasListaComponent {
  private readonly api = inject(NotaProveedorService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = NOTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly facturaId = input<number>();
  readonly period = input<{ desde: string; hasta: string }>();
  /** A new value reads the list again. */
  readonly version = input(0);
  /** A note was approved or voided: what is owed changed. */
  readonly changed = output<void>();

  readonly notes = signal<NotaProveedor[]>([]);
  readonly loading = signal(false);
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly voiding = signal<NotaProveedor | null>(null);
  private reading?: Subscription;

  constructor() {
    effect(() => {
      this.facturaId();
      this.period();
      this.version();
      untracked(() => this.load());
    });
  }

  load(keepError = false): void {
    const invoice = this.facturaId();
    const period = this.period();
    if (!invoice && !period) return;
    this.loading.set(true);
    if (!keepError) this.error.set(null);
    this.reading?.unsubscribe();
    this.reading = (invoice ? this.api.deFactura(invoice) : this.api.delPeriodo(period!.desde, period!.hasta))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: notes => {
          this.notes.set(notes);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.error.set(err.status === 403
            ? forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }

  confirmApprove(note: NotaProveedor): void {
    this.confirm.confirm({
      key: 'notas', header: note.numero, message: this.ui.APPROVE_CONFIRM(note.numero), icon: 'pi pi-question-circle',
      acceptLabel: this.ui.APPROVE, rejectLabel: this.common.CANCEL,
      accept: () => this.run(this.api.aprobar(note.id, note.version), this.ui.APPROVED),
    });
  }

  voidNote(note: NotaProveedor, motivo: string): void {
    this.run(this.api.anular(note.id, note.version, motivo), this.ui.VOIDED);
  }

  private run(command: Observable<NotaProveedor>, done: string): void {
    this.acting.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.acting.set(false);
        this.voiding.set(null);
        this.notes.update(list => list.map(n => n.id === updated.id ? updated : n));
        this.notice.set(done);
        this.changed.emit();
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.voiding.set(null);
        this.error.set(err.status === 403
          ? serverDetail(err) || forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.ACTION_ERROR);
        if (err.status === 409) this.load(true);
      },
    });
  }
}
