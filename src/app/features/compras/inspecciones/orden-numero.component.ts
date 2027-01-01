import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { COMPRAS_UI, INSPECCION_UI } from '@core/constants';
import { OrdenCompraService } from '@core/services';

@Component({
  selector: 'app-orden-numero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @if (number(); as value) {
      <a [routerLink]="['/compras/ordenes', id()]">{{ value }}</a>
    } @else {
      <span>{{ number() === null ? fallback : pending }}</span>
    }
  `,
})
export class OrdenNumeroComponent {
  private readonly api = inject(OrdenCompraService);

  readonly id = input.required<number>();
  readonly fallback = INSPECCION_UI.ORDER_UNREADABLE;
  readonly pending = COMPRAS_UI.COMMON.NO_VALUE;
  readonly number = toSignal(toObservable(this.id).pipe(
    switchMap(id => this.api.obtener(id).pipe(map(order => order.numero), catchError(() => of(null)))),
  ));
}
