import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Observable } from 'rxjs';
import { BASE_REPARTO, COSTOS_UI, COSTO_ESTADO, COSTO_SEVERITY, TIPO_COSTO } from '@core/constants/costos.constants';
import { CostoDestino } from '@core/models/costos.model';
import { CostoService } from '@core/services/costo.service';
import { gestionError } from '@core/utils/gestion-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { secondSignatureText } from '@core/utils/second-signature';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-destino-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ApprovalNoteComponent, IsoDatePipe, CurrencyPipe, DecimalPipe, RouterLink, ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule,
    TableModule, TagModule, ToastModule, LoadErrorComponent, MotivoDialogComponent, RequiereDeshabilitarDirective, ProductoLabelComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ document() ? ui.DETAIL(document()!.numero) : ui.TITLE }}</h1>
        @if (document(); as d) {
          <p><p-tag [value]="states[d.estado]" [severity]="severity[d.estado]" /> {{ types[d.tipo] }} · {{ d.proveedorNombre }}
            · {{ d.fecha | isoDate }}</p>
          <app-approval-note [note]="d.notaAprobacion" />
        }
      </div>
      <div class="action-buttons">
        <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/costos/destino" />
        @if (document(); as d) {
          @if (!d.referencia && d.estado === 'BORRADOR') {
            <p-button [label]="ui.VOID" icon="pi pi-ban" severity="danger" [outlined]="true"
              appRequiereDeshabilitar="costos.destino.registrar" (onClick)="confirming.set('anular')" />
          }
          @if (!d.referencia && d.puedeAprobar) {
            <p-button [label]="d.estado === 'APLICANDO' ? ui.APPLY_RETRY : ui.APPLY" icon="pi pi-check" [loading]="busy()"
              (onClick)="confirming.set('aplicar')" />
          }
          @if (!d.referencia && (d.estado === 'APLICADO' || d.estado === 'REVIRTIENDO')) {
            <p-button [label]="d.estado === 'REVIRTIENDO' ? ui.REVERT_RETRY : ui.REVERT" icon="pi pi-undo" severity="danger"
              [outlined]="true" [loading]="busy()" appRequiereDeshabilitar="costos.destino.aplicar" (onClick)="reverting.set(true)" />
          }
        }
      </div>
    </div>

    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else if (document(); as d) {
      @if (actionError()) { <p-message severity="error" role="alert" [text]="actionError()!" /> }
      @if (d.referencia) { <p-message severity="info" [text]="ui.READ_ONLY_NOTE(d.referencia)" /> }
      @if (d.estado === 'APLICANDO' || d.estado === 'REVIRTIENDO') { <p-message severity="warn" [text]="ui.PENDING_NOTE" /> }
      <div class="surface-panel">
      <p><strong>{{ d.importe | currency: 'USD' }}</strong> · {{ bases[d.base] }}
        @if (d.referencia) { · {{ ui.ESTIMATED }}: {{ (d.estimado ?? 0) | currency: 'USD' }} }
        · {{ ui.CAPITALIZED }}: {{ (d.capitalizado ?? 0) | currency: 'USD' }}
        · {{ ui.VARIANCE }}: {{ (d.variacion ?? 0) | currency: 'USD' }}</p>
      </div>
      <section class="surface-panel">
      <h2>{{ ui.REPARTO_TITLE }}</h2>
      <p-table [value]="d.repartos" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.ORDER }}</th><th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.QUANTITY }}</th>
            <th class="num">{{ ui.VALUE }}</th><th class="num">{{ ui.SHARE }}</th><th class="num">{{ ui.CAPITALIZED }}</th>
            <th class="num">{{ ui.VARIANCE }}</th></tr>
        </ng-template>
        <ng-template #body let-r>
          <tr>
            <td><a [routerLink]="['/compras/ordenes', r.ordenId]">{{ r.ordenNumero }}</a></td>
            <td><app-producto-label [id]="r.productoId" /></td>
            <td class="num">{{ r.cantidad | number: '1.0-4' }}</td>
            <td class="num">{{ r.valor | currency: 'USD' }}</td>
            <td class="num">{{ r.importe | currency: 'USD' }}</td>
            <td class="num">{{ r.capitalizado === null ? '—' : (r.capitalizado | currency: 'USD') }}</td>
            <td class="num">{{ r.variacion === null ? '—' : (r.variacion | currency: 'USD') }}</td>
          </tr>
        </ng-template>
      </p-table>
      </section>
    }

    <app-motivo-dialog [(visible)]="reverting" [heading]="ui.REVERT" [help]="ui.REVERT_HELP" [confirmLabel]="ui.REVERT"
      [busy]="busy()" [error]="actionError() ?? ''" (confirmed)="revert($event)" />
    <p-dialog [header]="confirming() === 'anular' ? ui.VOID : ui.APPLY" [visible]="confirming() !== null"
      (visibleChange)="confirming.set(null)" [modal]="true" styleClass="dialog-sm">
      <p>{{ confirming() === 'anular' ? ui.VOID_CONFIRM : applyConfirm() }}</p>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="confirming.set(null)" />
        <p-button type="button" [label]="ui.CONFIRM" [loading]="busy()" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.num { text-align: right; white-space: nowrap; }`,
})
export class DestinoDetailPageComponent {
  private readonly api = inject(CostoService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = COSTOS_UI;
  readonly applyConfirm = secondSignatureText(this.ui.APPLY_CONFIRM, this.ui.APPLY_CONFIRM_EXEMPT);
  readonly types = TIPO_COSTO;
  readonly states = COSTO_ESTADO;
  readonly severity = COSTO_SEVERITY;
  readonly bases = BASE_REPARTO;
  readonly document = signal<CostoDestino | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly confirming = signal<'aplicar' | 'anular' | null>(null);
  readonly reverting = signal(false);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: document => { this.apply(document); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  confirm(): void {
    const action = this.confirming();
    if (action === 'aplicar') this.run(this.api.aplicar(this.id), this.ui.APPLIED);
    if (action === 'anular') this.run(this.api.anular(this.id), this.ui.VOIDED);
  }

  revert(motivo: string): void {
    this.run(this.api.revertir(this.id, motivo), this.ui.REVERTED);
  }

  private run(request: Observable<CostoDestino>, done: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: document => {
        this.apply(document);
        this.close();
        this.toast.add({ severity: 'success', summary: done });
      },
      error: (e: unknown) => {
        this.close();
        this.actionError.set(gestionError(e, this.ui.ACTION_ERROR));
        // The document may be left APLICANDO or REVIRTIENDO: show the state the server kept.
        this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ next: document => this.apply(document), error: () => undefined });
      },
    });
  }

  private close(): void {
    this.busy.set(false);
    this.confirming.set(null);
    this.reverting.set(false);
  }

  private apply(document: CostoDestino): void {
    this.document.set(document);
  }
}
