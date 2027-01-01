import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { Observable } from 'rxjs';
import { COMPRAS_UI, REVISION_UI } from '@core/constants';
import { OrdenCompra, RevisionOrden } from '@core/models';
import { RevisionOrdenService, SessionService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from './iso-date.pipe';
import { OrdenRevisarDialogComponent } from './orden-revisar-dialog.component';
import { UiError, serverDetail } from './orden-utils';

@Component({
  selector: 'app-orden-revisiones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [CurrencyPipe, DatePipe, IsoDatePipe, ButtonModule, ConfirmDialogModule, MessageModule, TagModule, MotivoDialogComponent,
    ProductoLabelComponent, UsuarioNombreComponent, RequiereDirective, OrdenRevisarDialogComponent],
  template: `
    <p-confirmDialog key="revisiones" />
    @if (visible()) {
      <section aria-labelledby="oc-det-rev">
        <header>
          <h2 id="oc-det-rev">{{ ui.TITLE }}</h2>
          @if (canPropose()) {
            <p-button *appRequiere="'compras.orden.revisar'" [label]="ui.PROPOSE" icon="pi pi-file-edit" severity="secondary"
              [outlined]="true" (onClick)="proposing.set(true)" />
          }
        </header>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
        @for (revision of revisions(); track revision.id) {
          <article [attr.aria-label]="ui.NAME(revision.numero)">
            <header>
              <strong>{{ ui.NAME(revision.numero) }}</strong>
              <p-tag [value]="ui.STATES[revision.estado]" [severity]="ui.SEVERITY[revision.estado]" />
              <span class="total">{{ ui.TOTAL }}: {{ revision.totalAntes | currency: 'USD' : 'symbol' : '1.2-2' }} →
                <strong>{{ revision.totalDespues | currency: 'USD' : 'symbol' : '1.2-2' }}</strong></span>
            </header>
            <p>{{ revision.motivo }}</p>
            <p class="muted">{{ ui.PROPOSED_BY }} <app-usuario-nombre [id]="revision.propuestaPor" /> · {{ revision.propuestaEn | date: 'dd/MM/yyyy HH:mm' }}</p>
            @if (revision.entregaDespues !== revision.entregaAntes) {
              <p>{{ ui.DELIVERY }}: {{ revision.entregaAntes | isoDate }} → {{ revision.entregaDespues | isoDate }}</p>
            }
            <ul>
              @for (line of revision.lineas; track line.lineaOrdenId) {
                <li>
                  @if (line.productoId !== null) { <app-producto-label [id]="line.productoId" /> }
                  @else { {{ line.descripcion }} }
                  · {{ ui.PENDING }} {{ line.pendienteAntes }} → <strong>{{ line.cantidadPendiente }}</strong>
                  · {{ ui.PRICE }} {{ line.precioAntes | currency: 'USD' : 'symbol' : '1.2-6' }} →
                  {{ line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}
                </li>
              }
            </ul>
            @if (revision.firmas.length) {
              <p class="muted">{{ ui.SIGNATURES }}:
                @for (signature of revision.firmas; track signature.nivel) {
                  <span>{{ signature.nombre }} ({{ signature.usuarioId ? ui.SIGNED : ui.UNSIGNED }})</span>
                }
              </p>
            }
            @if (revision.motivoResolucion) { <p class="muted">{{ ui.ANSWER }}: {{ revision.motivoResolucion }}</p> }
            @if (revision.estado === 'PENDIENTE') {
              @if (!revision.vigente) { <p-message severity="warn" [text]="ui.STALE" /> }
              @else if (revision.impedimentoFirma) { <p-message severity="info" [text]="revision.impedimentoFirma" /> }
              <div class="buttons">
                @if (revision.vigente) {
                  <p-button *appRequiere="'compras.orden.aprobar'" [label]="ui.APPROVE" icon="pi pi-check" size="small"
                    [ariaLabel]="ui.ARIA(ui.APPROVE, revision.numero)" [disabled]="!!revision.impedimentoFirma" [loading]="acting()"
                    (onClick)="confirmApprove(revision)" />
                  <p-button *appRequiere="'compras.orden.aprobar'" [label]="ui.REJECT" icon="pi pi-undo" size="small" severity="danger"
                    [outlined]="true" [ariaLabel]="ui.ARIA(ui.REJECT, revision.numero)" (onClick)="resolving.set({ revision, discard: false })" />
                }
                <p-button *appRequiere="'compras.orden.revisar'" [label]="ui.DISCARD" icon="pi pi-trash" size="small" severity="secondary"
                  [outlined]="true" [ariaLabel]="ui.ARIA(ui.DISCARD, revision.numero)" (onClick)="resolving.set({ revision, discard: true })" />
              </div>
            }
          </article>
        } @empty {
          @if (!error()) { <p class="muted">{{ ui.EMPTY }}</p> }
        }
      </section>
    }
    @if (proposing()) {
      <app-orden-revisar-dialog [order]="order()" [visible]="true" (visibleChange)="proposing.set($event)" (proposed)="onProposed()"
        (stale)="onStale($event)" />
    }
    @if (resolving(); as target) {
      <app-motivo-dialog [visible]="true" (visibleChange)="resolving.set(null)"
        [heading]="ui.ARIA(target.discard ? ui.DISCARD : ui.REJECT, target.revision.numero)"
        [help]="target.discard ? ui.DISCARD_HELP : ui.REJECT_HELP" [confirmLabel]="target.discard ? ui.DISCARD : ui.REJECT"
        [maxLength]="500" [busy]="acting()" (confirmed)="resolve($event)" />
    }
  `,
  styles: `
    h2 { margin: 0; font-size: 1.15rem; }
    header, .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    section > header { justify-content: space-between; margin-bottom: 0.75rem; }
    article { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; margin-bottom: 0.75rem; }
    p, ul { margin: 0.35rem 0; overflow-wrap: anywhere; }
    .total { margin-left: auto; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class OrdenRevisionesComponent {
  private readonly api = inject(RevisionOrdenService);
  private readonly confirm = inject(ConfirmationService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = REVISION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly order = input.required<OrdenCompra>();
  /** The order has to be read again; the message outlives the reload. */
  readonly changed = output<{ severity: 'success' | 'error'; summary: string }>();

  readonly revisions = signal<RevisionOrden[]>([]);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly acting = signal(false);
  readonly proposing = signal(false);
  readonly resolving = signal<{ revision: RevisionOrden; discard: boolean } | null>(null);

  private readonly open = computed(() => ['APROBADA', 'PARCIAL'].includes(this.order().estado));
  readonly visible = computed(() => this.open() || this.revisions().length > 0 || !!this.error());
  readonly canPropose = computed(() => this.open() && !this.revisions().some(r => r.estado === 'PENDIENTE')
    && this.order().lineas.some(l => l.saldo > 0));

  constructor() {
    effect(() => {
      this.order();
      untracked(() => this.load());
    });
  }

  load(): void {
    if (!this.session.can('compras.orden.consultar')) return;
    this.api.listar(this.order().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: revisions => this.revisions.set(revisions),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  onProposed(): void {
    this.error.set(null);
    this.notice.set(this.ui.SAVED);
    this.load();
  }

  onStale(message: string): void {
    this.changed.emit({ severity: 'error', summary: message });
  }

  confirmApprove(revision: RevisionOrden): void {
    this.confirm.confirm({
      key: 'revisiones', header: this.ui.NAME(revision.numero), message: revision.motivo, icon: 'pi pi-question-circle',
      acceptLabel: this.ui.APPROVE, rejectLabel: this.common.CANCEL,
      accept: () => this.run(this.api.aprobar(this.order().id, revision.id, revision.version), true),
    });
  }

  resolve(motivo: string): void {
    const target = this.resolving()!;
    const { id, version } = target.revision;
    const orderId = this.order().id;
    this.run(target.discard ? this.api.descartar(orderId, id, version, motivo) : this.api.rechazar(orderId, id, version, motivo), false);
  }

  private run(command: Observable<RevisionOrden>, approval: boolean): void {
    this.acting.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.acting.set(false);
        this.resolving.set(null);
        this.revisions.update(list => list.map(r => r.id === updated.id ? updated : r));
        if (approval) this.changed.emit({ severity: 'success', summary: this.ui.APPROVED });
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.resolving.set(null);
        const message = err.status === 403
          ? serverDetail(err) || forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.ACTION_ERROR;
        if (err.status === 409) this.changed.emit({ severity: 'error', summary: message });
        else this.error.set(message);
      },
    });
  }
}
