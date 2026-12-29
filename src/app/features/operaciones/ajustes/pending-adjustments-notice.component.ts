import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { Subject, catchError, map, merge, of, switchMap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { AjusteService, SessionService } from '@core/services';

@Component({
  selector: 'app-pending-adjustments-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, MessageModule],
  template: `
    <div role="status">
      @if (failed()) {
        <p-message severity="warn">
          {{ ui.COUNTER_ERROR }}
          <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" size="small" [text]="true" (onClick)="retry.next()" />
        </p-message>
      } @else if (pending()) {
        <p-message severity="info" icon="pi pi-clock">
          {{ ui.COUNTER(pending()) }}
          <a routerLink="/operaciones/ajustes" [queryParams]="{ estado: 'PENDIENTE' }">{{ ui.COUNTER_LINK }}</a>
        </p-message>
      }
    </div>
  `,
  styles: `
    div:not(:empty) { margin-bottom: 1rem; }
    a { margin-left: 0.5rem; }
  `,
})
export class PendingAdjustmentsNoticeComponent {
  private readonly ajustes = inject(AjusteService);

  readonly ui = INVENTARIO_UI.AJUSTES.APPROVAL;
  readonly common = INVENTARIO_UI.COMMON;
  readonly pending = signal(0);
  readonly failed = signal(false);
  readonly retry = new Subject<void>();

  constructor() {
    const session = inject(SessionService);
    const context = toObservable(session.contextKey);
    merge(context, this.retry.pipe(map(() => null))).pipe(
      switchMap(() => this.ajustes.listar(0, 1, { estado: ['PENDIENTE'] }).pipe(
        map(page => page.totalElementos),
        catchError(() => of(null)))),
      takeUntilDestroyed(),
    ).subscribe(total => {
      this.failed.set(total === null);
      this.pending.set(total ?? 0);
    });
  }
}
