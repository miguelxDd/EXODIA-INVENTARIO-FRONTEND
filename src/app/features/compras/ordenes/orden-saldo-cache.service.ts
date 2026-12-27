import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { OrdenCompraService } from '@core/services';
import { RefCache } from '@core/services/ref-cache';
import { PendingSummary, summarizePending } from './orden-utils';

// The list only brings a sum in captured units, so the lines of each pending order are read from its detail.
@Injectable()
export class OrdenSaldoCacheService extends RefCache<number, PendingSummary> {
  private readonly orders = inject(OrdenCompraService);

  protected fetch(id: number): Observable<PendingSummary> {
    return this.orders.obtener(id).pipe(map(order => summarizePending(order.lineas)));
  }
}
