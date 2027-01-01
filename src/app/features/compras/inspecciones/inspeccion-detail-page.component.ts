import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable, catchError, filter, of, switchMap } from 'rxjs';
import { COMPRAS_UI, DISPUTA_UI, INSPECCION_UI } from '@core/constants';
import { ActaInspeccion, InspeccionRecepcion } from '@core/models';
import { DevolucionProveedorService, InspeccionService, SessionService } from '@core/services';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { DisputasDocumentoComponent } from '../disputas/disputas-documento.component';
import { ActaDialogComponent } from './acta-dialog.component';
import { OrdenNumeroComponent } from './orden-numero.component';

@Component({
  selector: 'app-inspeccion-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [DatePipe, DecimalPipe, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule, TableModule,
    TagModule, ProductoLabelComponent, UsuarioNombreComponent, ActaDialogComponent, OrdenNumeroComponent, DisputasDocumentoComponent],
  template: `
    <p-confirmDialog />
    <div class="page-header">
      <div>
        <h1>{{ inspection()?.numero ?? ui.TITLE }}
          @if (inspection(); as i) { <p-tag [value]="ui.STATES[i.estado]" [severity]="ui.SEVERITY[i.estado]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/inspecciones" />
    </div>
    <section class="surface-panel">
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (inspection(); as i) {
        <div class="stack">
          <p>{{ ui.ORDER }}: <app-orden-numero [id]="i.ordenId" /> · {{ i.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</p>
          <div class="buttons">
            @if (canInspect()) { <p-button [label]="ui.REPORT.NEW" icon="pi pi-clipboard" (onClick)="reporting.set(true)" /> }
            @if (canReturn()) {
              <p-button [label]="ui.RETURN" icon="pi pi-replay" severity="secondary" [loading]="acting()" (onClick)="confirmReturn()" />
            }
            @if (canReplace()) {
              <p-button [label]="ui.REPLACEMENT" icon="pi pi-refresh" severity="secondary" [outlined]="true" [loading]="acting()"
                (onClick)="confirmReplacement()" />
            }
            @if (i.devolucionId) {
              <a [routerLink]="['/compras/devoluciones', i.devolucionId]">{{ ui.SEE_RETURN }}</a>
            }
            @if (i.reposicionAutorizada) { <p-tag severity="info" [value]="ui.REPLACEMENT_DONE" /> }
          </div>
          <p-table [value]="i.lineas" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr><th>{{ ui.PRODUCT }}</th><th class="num">{{ ui.RECEIVED }}</th><th class="num">{{ ui.REPORT.ACCEPTED }}</th>
                <th class="num">{{ ui.REPORT.REJECTED }}</th><th class="num">{{ ui.REPORT.PENDING }}</th></tr>
            </ng-template>
            <ng-template #body let-line>
              <tr>
                <td><app-producto-label [id]="line.productoId" /></td>
                <td class="num">{{ line.cantidad | number: '1.0-6' }}</td>
                <td class="num">{{ line.aceptada | number: '1.0-6' }}</td>
                <td class="num">{{ line.rechazada | number: '1.0-6' }}</td>
                <td class="num">{{ line.porInspeccionar | number: '1.0-6' }}</td>
              </tr>
            </ng-template>
          </p-table>
          <section aria-labelledby="in-actas">
            <h2 id="in-actas">{{ ui.REPORTS }}</h2>
            @for (acta of i.actas; track acta.id) {
              <article>
                <p>{{ acta.observacion }}</p>
                <p class="muted"><app-usuario-nombre [id]="acta.inspector" /> · {{ acta.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</p>
                @for (line of acta.lineas; track line.lineaId) {
                  @if (line.motivo) { <p class="muted">{{ ui.REJECT_REASON }}: {{ line.motivo }}</p> }
                }
                @if (acta.evidencia) {
                  <p-button [label]="acta.evidencia" icon="pi pi-download" severity="secondary" [text]="true" (onClick)="download(acta)" />
                }
              </article>
            } @empty {
              <p class="muted">{{ ui.NO_REPORTS }}</p>
            }
          </section>
          <app-disputas-documento subject="INSPECCION" [subjectId]="i.id" [subjectName]="disputeUi.SUBJECTS.INSPECCION + ' ' + i.numero"
            [orderId]="i.ordenId" />
        </div>
        @if (reporting()) {
          <app-acta-dialog [inspection]="i" [visible]="true" (visibleChange)="reporting.set($event)" (saved)="onSaved($event)" />
        }
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    h2 { font-size: 1.15rem; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
    article { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; margin-bottom: 0.5rem; }
  `,
})
export class InspeccionDetailPageComponent {
  private readonly api = inject(InspeccionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly returns = inject(DevolucionProveedorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);

  readonly ui = INSPECCION_UI;
  readonly disputeUi = DISPUTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly inspection = signal<InspeccionRecepcion | null>(null);
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly reporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  private readonly rejected = computed(() => !!this.inspection()?.lineas.some(l => l.rechazada > 0));
  /** A voided return frees the rejected goods again; unread, the link is taken as live. */
  private readonly voidedReturn = signal<number | null>(null);
  private readonly liveReturn = computed(() => {
    const id = this.inspection()?.devolucionId ?? null;
    return id !== null && id !== this.voidedReturn();
  });
  readonly canInspect = computed(() => !!this.inspection()?.lineas.some(l => l.porInspeccionar > 0)
    && this.session.can('compras.recepcion.inspeccionar'));
  readonly canReturn = computed(() => this.rejected() && !this.liveReturn()
    && this.session.can('compras.devolucion.crear'));
  readonly canReplace = computed(() => this.rejected() && !this.liveReturn() && !this.inspection()?.reposicionAutorizada
    && this.session.can('compras.recepcion.autorizar_reposicion'));

  constructor() {
    toObservable(computed(() => this.inspection()?.devolucionId ?? null)).pipe(
      filter(id => id !== null),
      switchMap(id => this.returns.obtener(id).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(),
    ).subscribe(found => this.voidedReturn.set(found?.estado === 'ANULADA' ? found.id : null));
    this.load();
  }

  load(): void {
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: inspection => {
        this.inspection.set(inspection);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  onSaved(inspection: InspeccionRecepcion): void {
    this.inspection.set(inspection);
    this.error.set(null);
    this.notice.set(this.ui.REPORT.SAVED);
  }

  confirmReturn(): void {
    this.ask(this.ui.RETURN, this.ui.RETURN_CONFIRM,
      () => this.send(this.api.devolver(this.id, this.inspection()!.version), this.ui.RETURN_DONE));
  }

  confirmReplacement(): void {
    this.ask(this.ui.REPLACEMENT, this.ui.REPLACEMENT_CONFIRM,
      () => this.send(this.api.autorizarReposicion(this.id, this.inspection()!.version), this.ui.REPLACEMENT_DONE));
  }

  download(acta: ActaInspeccion): void {
    this.api.evidencia(this.id, acta.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, acta.evidencia!),
      error: () => this.error.set(this.ui.LOAD_ERROR),
    });
  }

  private ask(header: string, message: string, accept: () => void): void {
    this.confirm.confirm({
      header, message, icon: 'pi pi-question-circle', acceptLabel: header, rejectLabel: this.common.CANCEL, accept,
    });
  }

  private send(command: Observable<InspeccionRecepcion>, done: string): void {
    this.acting.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: inspection => {
        this.acting.set(false);
        this.inspection.set(inspection);
        this.notice.set(done);
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
        if (err.status === 409) this.load();
      },
    });
  }
}
