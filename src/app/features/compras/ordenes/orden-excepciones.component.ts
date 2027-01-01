import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { Observable } from 'rxjs';
import { COMPRAS_UI, EXCEPCION_UI } from '@core/constants';
import { ExcepcionOfertas } from '@core/models';
import { CotizacionService, SessionService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { UiError, serverDetail } from './orden-utils';

type Asking = { readonly kind: 'ask' } | { readonly kind: 'approve' | 'reject'; readonly id: number };

/** Exceptions to the minimum of offers of one order. */
@Component({
  selector: 'app-orden-excepciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, ButtonModule, MessageModule, TagModule, MotivoDialogComponent, UsuarioNombreComponent],
  template: `
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @for (x of list(); track x.id) {
      <article [attr.aria-label]="ui.TITLE">
        <header>
          <strong>{{ ui.TITLE }}</strong>
          <p-tag [value]="ui.STATES[x.estado]" [severity]="ui.SEVERITY[x.estado]" />
          <span>{{ ui.AMOUNT((x.monto | currency: 'USD' : 'symbol' : '1.2-2') ?? '') }}</span>
        </header>
        <p>{{ ui.REASON }}: {{ x.motivo }}</p>
        <p class="muted">{{ ui.REQUESTED_BY }} <app-usuario-nombre [id]="x.pedidaPor" /> · {{ x.pedidaEn | date: 'dd/MM/yyyy HH:mm' }}
          @if (x.resueltaPor) { · {{ ui.RESOLVED_BY }} <app-usuario-nombre [id]="x.resueltaPor" /> }
        </p>
        @if (x.motivoResolucion) { <p>{{ ui.ANSWER }}: {{ x.motivoResolucion }}</p> }
        @if (x.estado === 'PENDIENTE' && canResolve) {
          <div class="buttons">
            <p-button [label]="ui.APPROVE" icon="pi pi-check" size="small" (onClick)="asking.set({ kind: 'approve', id: x.id })" />
            <p-button [label]="ui.REJECT" icon="pi pi-times" size="small" severity="danger" [outlined]="true"
              (onClick)="asking.set({ kind: 'reject', id: x.id })" />
          </div>
        }
      </article>
    }
    @if (canAsk()) {
      <div><p-button [label]="ui.ASK" icon="pi pi-flag" severity="secondary" [outlined]="true" size="small"
        (onClick)="asking.set({ kind: 'ask' })" /></div>
    }
    @if (asking(); as a) {
      <app-motivo-dialog [visible]="true" (visibleChange)="asking.set(null)"
        [heading]="a.kind === 'ask' ? ui.ASK : a.kind === 'approve' ? ui.APPROVE : ui.REJECT"
        [help]="a.kind === 'ask' ? ui.ASK_HELP : a.kind === 'approve' ? ui.APPROVE_HELP : ui.REJECT_HELP"
        [confirmLabel]="a.kind === 'ask' ? ui.ASK : a.kind === 'approve' ? ui.APPROVE : ui.REJECT"
        [maxLength]="500" [busy]="acting()" (confirmed)="confirm($event)" />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 0.5rem; }
    article { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; }
    header, .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    p { margin: 0.35rem 0; overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class OrdenExcepcionesComponent {
  private readonly api = inject(CotizacionService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = EXCEPCION_UI;
  readonly orderId = input.required<number>();
  /** The evaluation says offers are missing. */
  readonly needed = input(false);
  readonly changed = output<void>();
  readonly list = signal<ExcepcionOfertas[]>([]);
  readonly loaded = signal(false);
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);
  readonly asking = signal<Asking | null>(null);
  readonly canResolve = this.session.can('compras.orden.aprobar');
  readonly canAsk = computed(() => this.needed() && this.loaded() && !this.list().some(x => x.estado === 'PENDIENTE')
    && this.session.can('compras.orden.crear'));

  constructor() {
    effect(() => {
      const id = this.orderId();
      untracked(() => this.api.excepciones(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => {
          this.list.set(list);
          this.loaded.set(true);
        },
        error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
      }));
    });
  }

  // The dialog needs a text, also to approve.
  confirm(motivo: string): void {
    const a = this.asking()!;
    this.run(a.kind === 'ask'
      ? this.api.pedirExcepcion(this.orderId(), motivo)
      : this.api.resolverExcepcion(a.id, a.kind === 'approve', motivo));
  }

  private run(command: Observable<ExcepcionOfertas[]>): void {
    this.acting.set(true);
    this.error.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.acting.set(false);
        this.asking.set(null);
        this.list.set(list);
        this.changed.emit();
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.asking.set(null);
        this.error.set(err.status === 403 ? forbiddenText(err, COMPRAS_UI.COMMON.FORBIDDEN_HINT)
          : serverDetail(err) || this.ui.ACTION_ERROR);
      },
    });
  }
}
