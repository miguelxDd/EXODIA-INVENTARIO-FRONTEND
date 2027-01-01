import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { COMPRAS_UI, DISPUTA_UI, RECEPCIONES_UI, RECEPCION_SEVERITY } from '@core/constants';
import { OrdenCompra, RecepcionDetalle } from '@core/models';
import { OrdenCompraService, SessionService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { DisputaAbrirDialogComponent } from '../disputas/disputa-abrir-dialog.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { RecepcionBodegaComponent } from './recepcion-bodega.component';
import { RecepcionLineasComponent } from './recepcion-lineas.component';

interface ReceiptsState {
  readonly loading: boolean;
  readonly receipts: RecepcionDetalle[];
  readonly error: string | null;
}

@Component({
  selector: 'app-orden-recepciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule, MessageModule, ProgressSpinnerModule, TagModule, UsuarioNombreComponent,
    RecepcionBodegaComponent, RecepcionLineasComponent, RouterLink, DisputaAbrirDialogComponent],
  template: `
    <section aria-labelledby="oc-det-receipts">
      <h2 id="oc-det-receipts">{{ ui.SECTION }}</h2>
      @if (state().loading) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" /></div>
      } @else if (state().error) {
        <div class="failed" role="alert">
          <p-message severity="error" [text]="state().error!" />
          <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="retry()" />
        </div>
      } @else {
        @for (receipt of state().receipts; track receipt.id) {
          <article>
            <header>
              <strong>{{ receipt.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</strong>
              <p-tag [value]="ui.STATES[receipt.estado]" [severity]="severity[receipt.estado]" />
              <app-usuario-nombre [id]="receipt.creadoPor" />
            </header>
            <app-recepcion-bodega [receipt]="receipt" />
            <app-recepcion-lineas [lines]="receipt.lineas" />
            @if (canDispute && receipt.estado === 'CONFIRMADA') {
              <div>
                <p-button [label]="disputeUi.NEW" icon="pi pi-comments" severity="secondary" [text]="true" size="small"
                  (onClick)="disputed.set(receipt)" />
              </div>
            }
          </article>
        } @empty {
          <p class="empty-msg">{{ ui.ORDER_EMPTY }}</p>
        }
        @if (canSeeDisputes) {
          <a [routerLink]="['/compras/disputas']" [queryParams]="{ ordenId: order().id }">{{ disputeUi.ORDER_LINK }}</a>
        }
      }
      @if (disputed(); as receipt) {
        <app-disputa-abrir-dialog subject="RECEPCION" [subjectId]="receipt.id" [orderId]="order().id"
          [subjectName]="disputeUi.SUBJECTS.RECEPCION + ' del ' + (receipt.creadoEn | date: 'dd/MM/yyyy HH:mm')" [visible]="true"
          (visibleChange)="disputed.set(null)" (opened)="openDispute($event.id)" />
      }
    </section>
  `,
  styles: `
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .failed, header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    article { display: flex; flex-direction: column; gap: 0.5rem; }
    article + article { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--p-content-border-color); }
    .empty-msg { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
  `,
})
export class OrdenRecepcionesComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  readonly order = input.required<OrdenCompra>();
  readonly disputeUi = DISPUTA_UI;
  readonly canSeeDisputes = this.session.can('compras.disputa.consultar');
  readonly canDispute = this.session.can('compras.disputa.gestionar');
  readonly disputed = signal<RecepcionDetalle | null>(null);
  readonly ui = RECEPCIONES_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly severity = RECEPCION_SEVERITY;
  readonly state = signal<ReceiptsState>({ loading: true, receipts: [], error: null });

  private readonly attempt = signal(0);
  private readonly revision = computed(() => {
    const { id, version, estado } = this.order();
    return `${id}:${version}:${estado}:${this.attempt()}`;
  });

  constructor() {
    toObservable(this.revision).pipe(
      switchMap(() => this.ordenes.recepcionesDeOrden(this.order().id).pipe(
        map((receipts): ReceiptsState => ({ loading: false, receipts, error: null })),
        catchError((err: UiError) => of<ReceiptsState>({ loading: false, receipts: [], error: this.message(err) })),
        startWith<ReceiptsState>({ loading: true, receipts: [], error: null }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(state => this.state.set(state));
  }

  openDispute(id: number): void {
    void this.router.navigate(['/compras/disputas', id]);
  }

  retry(): void {
    this.attempt.update(n => n + 1);
  }

  private message(err: UiError): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    return serverDetail(err) || this.ui.LOAD_ERROR;
  }
}
