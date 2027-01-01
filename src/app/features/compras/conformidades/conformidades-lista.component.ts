import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Observable, Subscription } from 'rxjs';
import { COMPRAS_UI, CONFORMIDAD_UI } from '@core/constants';
import { Conformidad, EstadoConformidad } from '@core/models';
import { ConformidadService, SessionService } from '@core/services';
import { forbiddenText, readApiError } from '@core/utils/api-error';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const PAGE_SIZE = 10;

interface Pending {
  readonly act: Conformidad;
  readonly kind: 'rechazar' | 'anular';
}

/** Conformities of one order or of the company, with what can be done to each. */
@Component({
  selector: 'app-conformidades-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [
    CurrencyPipe, DatePipe, DecimalPipe, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, PaginatorModule,
    ProgressSpinnerModule, TagModule, ToastModule, MotivoDialogComponent, TerceroLabelComponent, UsuarioNombreComponent,
    RequiereDirective, IsoDatePipe,
  ],
  template: `
    <p-toast key="conformidades" />
    <p-confirmDialog key="conformidades" />
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" /></div>
    } @else if (failed()) {
      <div role="alert">
        <p-message severity="error" [text]="failed()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else {
      @for (act of acts(); track act.id) {
        <article class="act" [attr.aria-label]="act.numero">
          <header>
            <strong>{{ act.numero }}</strong>
            <p-tag [value]="ui.STATES[act.estado]" [severity]="ui.SEVERITY[act.estado]" />
            <span>{{ act.fecha | isoDate }}</span>
            @if (act.hito) { <span class="muted">{{ act.hito }}</span> }
            <strong class="amount">{{ act.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
          </header>
          @if (ordenId() === undefined) {
            <p class="context">
              <a [routerLink]="['/compras/ordenes', act.ordenId]">{{ act.ordenNumero }}</a> · <app-tercero-label [id]="act.proveedorId" />
            </p>
          }
          <ul>
            @for (line of act.lineas; track line.lineaOrdenId) {
              <li>{{ line.descripcion }}: {{ line.cantidad | number: '1.0-6' }} {{ line.unidad }}</li>
            }
          </ul>
          @if (act.observaciones) { <p class="context">{{ act.observaciones }}</p> }
          @if (act.evidencia) { <p class="context muted">{{ act.evidencia }}</p> }
          <p class="context muted">
            {{ ui.REGISTERED_BY }} <app-usuario-nombre [id]="act.registradaPor" /> · {{ act.registradaEn | date: 'dd/MM/yyyy HH:mm' }}
            @if (act.resueltaPor) {
              · {{ ui.RESOLVED_BY }} <app-usuario-nombre [id]="act.resueltaPor" /> · {{ act.resueltaEn | date: 'dd/MM/yyyy HH:mm' }}
            }
          </p>
          @if (act.motivo) { <p class="context">{{ ui.REASON }}: {{ act.motivo }}</p> }
          <ng-container *appRequiere="'compras.conformidad.aprobar'">
            @if (act.estado === 'PENDIENTE') {
              @if (own(act)) { <p class="context muted">{{ ui.OWN }}</p> }
              <div class="buttons">
                @if (!own(act)) {
                  <p-button [label]="ui.APPROVE" icon="pi pi-check" size="small" [ariaLabel]="ui.ARIA(ui.APPROVE, act.numero)"
                    [loading]="acting() === act.id" (onClick)="confirmApprove(act)" />
                }
                <p-button [label]="ui.REJECT" icon="pi pi-times" size="small" severity="danger" [outlined]="true"
                  [ariaLabel]="ui.ARIA(ui.REJECT, act.numero)" (onClick)="ask(act, 'rechazar')" />
              </div>
            } @else if (act.estado === 'APROBADA') {
              <div class="buttons">
                <p-button [label]="ui.VOID" icon="pi pi-ban" size="small" severity="secondary" [outlined]="true"
                  [ariaLabel]="ui.ARIA(ui.VOID, act.numero)" (onClick)="ask(act, 'anular')" />
              </div>
            }
          </ng-container>
        </article>
      } @empty {
        <p class="empty-msg">{{ ordenId() === undefined ? ui.EMPTY : ui.EMPTY_ORDER }}</p>
      }
      @if (total() > size) {
        <p-paginator [first]="page() * size" [rows]="size" [totalRecords]="total()" (onPageChange)="goTo($event)" />
      }
    }

    @if (pending(); as p) {
      <app-motivo-dialog [visible]="true" (visibleChange)="pending.set(null)"
        [heading]="ui.ACTION_HEADING(p.kind === 'rechazar' ? ui.REJECT : ui.VOID, p.act.numero)"
        [help]="p.kind === 'rechazar' ? ui.REJECT_HELP : ui.VOID_HELP"
        [confirmLabel]="p.kind === 'rechazar' ? ui.REJECT : ui.VOID" [maxLength]="500" [busy]="acting() !== null"
        (confirmed)="resolve($event)" />
    }
  `,
  styles: `
    .act { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; margin-bottom: 0.75rem; }
    header, .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .amount { margin-left: auto; }
    ul { margin: 0.5rem 0; padding-left: 1.25rem; }
    .context { margin: 0.35rem 0; overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); }
    .empty-msg { text-align: center; padding: 1rem; color: var(--p-text-muted-color); }
  `,
})
export class ConformidadesListaComponent {
  private readonly api = inject(ConformidadService);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = CONFORMIDAD_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly size = PAGE_SIZE;

  readonly ordenId = input<number | undefined>(undefined);
  readonly estado = input<EstadoConformidad | null>(null);
  /** A new value reads the list again, after something was registered outside. */
  readonly version = input(0);
  /** An act was resolved: the order behind it changed. */
  readonly resolved = output<void>();

  readonly acts = signal<Conformidad[]>([]);
  readonly total = signal(0);
  readonly page = signal(0);
  readonly loading = signal(true);
  readonly failed = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly acting = signal<number | null>(null);
  readonly pending = signal<Pending | null>(null);
  private reading?: Subscription;

  constructor() {
    effect(() => {
      this.ordenId();
      this.estado();
      this.version();
      untracked(() => {
        this.page.set(0);
        this.load();
      });
    });
  }

  own(act: Conformidad): boolean {
    return !this.session.sinSegundaFirma() && act.registradaPor === this.session.userId();
  }

  load(): void {
    this.loading.set(true);
    this.failed.set(null);
    this.reading?.unsubscribe();
    this.reading = this.api.listar({ ordenId: this.ordenId(), estado: this.estado(), pagina: this.page(), tamano: PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          this.acts.set(page.contenido);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: (err: UiError) => {
          this.failed.set(err.status === 403
            ? forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
  }

  goTo(event: PaginatorState): void {
    this.page.set(event.page ?? 0);
    this.load();
  }

  confirmApprove(act: Conformidad): void {
    this.confirm.confirm({
      key: 'conformidades',
      header: act.numero,
      message: this.ui.APPROVE_CONFIRM(act.numero),
      icon: 'pi pi-question-circle',
      acceptLabel: this.ui.APPROVE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.run(act, this.api.aprobar(act.id, act.version), this.ui.APPROVED),
    });
  }

  ask(act: Conformidad, kind: Pending['kind']): void {
    this.error.set(null);
    this.pending.set({ act, kind });
  }

  resolve(motivo: string): void {
    const { act, kind } = this.pending()!;
    const rejecting = kind === 'rechazar';
    const command = rejecting ? this.api.rechazar(act.id, act.version, motivo) : this.api.anular(act.id, act.version, motivo);
    this.run(act, command, rejecting ? this.ui.REJECTED : this.ui.VOIDED);
  }

  private run(act: Conformidad, command: Observable<Conformidad>, done: string): void {
    this.acting.set(act.id);
    this.error.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.acting.set(null);
        this.pending.set(null);
        this.acts.update(list => list.map(a => a.id === updated.id ? updated : a));
        this.toast.add({ key: 'conformidades', severity: 'success', summary: done });
        this.resolved.emit();
      },
      error: (err: UiError) => {
        this.acting.set(null);
        this.pending.set(null);
        // A named rule says what happened; a plain conflict means the act on screen is old.
        const stale = err.status === 409 && !/^COM-[A-Z]{3}-\d{3}$/.test(readApiError(err).codigo ?? '');
        this.error.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT)
          : stale ? this.ui.CONFLICT : serverDetail(err) || this.ui.ACTION_ERROR);
        if (err.status === 409) this.load();
      },
    });
  }
}
