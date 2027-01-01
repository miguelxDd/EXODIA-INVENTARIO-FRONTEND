import { CurrencyPipe, DatePipe } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { DISPUTA_UI } from '@core/constants';
import { Disputa } from '@core/models';
import { DisputaService, NotaProveedorService, OrdenCompraService } from '@core/services';

export interface OpcionCumplimiento {
  readonly id: number;
  readonly label: string;
}

const usd = (value: number) => new CurrencyPipe('en-US').transform(value, 'USD')!;
const day = (value: string) => new DatePipe('en-US').transform(value, 'dd/MM/yyyy HH:mm')!;

/** The documents with which the supplier can have met what was agreed, told by number or date. */
@Injectable({ providedIn: 'root' })
export class CumplimientoService {
  private readonly disputas = inject(DisputaService);
  private readonly notas = inject(NotaProveedorService);
  private readonly ordenes = inject(OrdenCompraService);

  opciones(dispute: Disputa): Observable<OpcionCumplimiento[]> {
    const since = Date.parse(dispute.creadoEn);
    switch (dispute.resolucion) {
      case 'NOTA_CREDITO':
        return (dispute.facturaId === null
          ? this.disputas.facturasDeOrden(dispute.ordenId).pipe(map(invoices => invoices.map(f => f.id)))
          : of([dispute.facturaId])).pipe(
          switchMap(ids => ids.length ? forkJoin(ids.map(id => this.notas.deFactura(id))) : of([])),
          map(lists => lists.flat()
            .filter(n => n.tipo === '05' && n.estado !== 'ANULADA' && n.total >= (dispute.importeAcordado ?? 0))
            .map(n => ({ id: n.id, label: `${n.numero} · ${n.numeroDocumento} · ${usd(n.total)}` }))),
        );
      case 'DEVOLUCION':
        return this.disputas.devolucionesDeOrden(dispute.ordenId).pipe(
          map(list => list.filter(d => d.estado === 'DESPACHADA' || d.estado === 'ACREDITADA' || d.estado === 'CERRADA_SIN_CREDITO')
            .map(d => ({ id: d.id, label: d.numero }))),
        );
      case 'REPOSICION':
        return this.ordenes.recepcionesDeOrden(dispute.ordenId).pipe(
          map(list => list.filter(r => r.estado === 'CONFIRMADA' && Date.parse(r.creadoEn) > since)
            .map(r => ({ id: r.id, label: DISPUTA_UI.RECEIPT(day(r.creadoEn)) }))),
        );
      case 'DESCUENTO_SIGUIENTE_PEDIDO':
        // The summary has no creation time nor discount: the server checks both.
        return this.ordenes.listar({ proveedorId: dispute.proveedorId, tamano: 100 }).pipe(
          map(page => page.contenido
            .filter(o => o.id !== dispute.ordenId && o.estado !== 'CANCELADA' && o.fechaEmision >= dispute.creadoEn.slice(0, 10))
            .map(o => ({ id: o.id, label: `${o.numero} · ${usd(o.total)}` }))),
        );
      default:
        return of([]);
    }
  }
}
