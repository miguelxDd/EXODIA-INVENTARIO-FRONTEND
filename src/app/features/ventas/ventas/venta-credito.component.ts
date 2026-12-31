import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MessageModule } from 'primeng/message';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { VENTAS_CREDITO_UI } from '@core/constants';
import { SessionService, VentaCajaService } from '@core/services';
import { UiError, errorText } from './venta-utils';

/** What Finance says about the customer before a credit sale or order is confirmed. */
@Component({
  selector: 'app-venta-credito',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, RouterLink, MessageModule],
  template: `
    @if (visible()) {
      <section class="credit" [attr.aria-label]="ui.TITLE" aria-live="polite">
        <strong>{{ ui.TITLE }}</strong>
        @if (state()?.error; as error) {
          <p-message severity="warn" [text]="error" />
        } @else if (state()?.data; as credit) {
          <dl>
            <div><dt>{{ ui.LIMIT }}</dt><dd>{{ credit.limite | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ ui.EXPOSURE }}</dt><dd>{{ credit.exposicion | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ ui.AVAILABLE }}</dt><dd>{{ credit.disponible | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            <div><dt>{{ ui.OVERDUE }}</dt><dd>{{ credit.vencido | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
          </dl>
          @if (credit.bloqueado) { <p-message severity="error" [text]="ui.BLOCKED(credit.bloqueoMotivo ?? '')" /> }
          @if (!credit.permitido) {
            <div role="status">
              <span>{{ ui.NOT_ALLOWED }}</span>
              <ul>@for (cause of credit.causas; track cause.codigo) { <li>{{ cause.mensaje }}</li> }</ul>
            </div>
          }
        }
        <a [routerLink]="['/finanzas/clientes', clienteId()]">{{ ui.AUTHORIZE }}</a>
      </section>
    }
  `,
  styles: `
    .credit { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.75rem; border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius); }
    dl { display: flex; flex-wrap: wrap; gap: 1.5rem; margin: 0; }
    dt { font-size: 0.875rem; color: var(--p-text-muted-color); }
    dd { margin: 0; }
    ul { margin: 0.25rem 0 0; padding-left: 1.25rem; }
  `,
})
export class VentaCreditoComponent {
  private readonly caja = inject(VentaCajaService);
  private readonly session = inject(SessionService);

  readonly clienteId = input.required<number | null>();
  readonly ui = VENTAS_CREDITO_UI;
  readonly visible = computed(() => this.clienteId() !== null && this.session.can('finanzas.cobrar.consultar'));

  readonly state = toSignal(combineLatest([toObservable(this.clienteId), toObservable(this.visible)]).pipe(
    switchMap(([id, visible]) => !visible || id === null ? of(null) : this.caja.credito(id).pipe(
      map(data => ({ data, error: null as string | null })),
      catchError((err: UiError) => of({ data: null, error: errorText(err, this.ui.LOAD_ERROR) })),
    )),
  ));
}
