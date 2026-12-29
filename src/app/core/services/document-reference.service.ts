import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import type { AccionCodigo } from '@core/constants/acciones.generated';
import { AjusteService } from './ajuste.service';
import { ConteoFisicoService } from './conteo-fisico.service';
import { OrdenCompraService } from './orden-compra.service';
import { PickingService } from './picking.service';
import { RecepcionService } from './recepcion.service';
import { RefCache } from './ref-cache';
import { SessionService } from './session.service';
import { TransferenciaService } from './transferencia.service';
import { VentaService } from './venta.service';

export interface DocumentRef {
  readonly number: string;
  readonly commands: readonly (string | number)[];
  readonly queryParams?: Readonly<Record<string, number>>;
}

interface DocumentSource {
  readonly action: AccionCodigo;
  load(id: number): Observable<DocumentRef>;
}

export type DocumentKey = `${string}:${number}`;

export const documentKey = (type: string, id: number): DocumentKey => `${type}:${id}`;

@Injectable({ providedIn: 'root' })
export class DocumentReferenceService extends RefCache<DocumentKey, DocumentRef> {
  private readonly access = inject(SessionService);
  private readonly recepciones = inject(RecepcionService);
  private readonly transferencias = inject(TransferenciaService);
  private readonly pickings = inject(PickingService);
  private readonly ajustes = inject(AjusteService);
  private readonly conteos = inject(ConteoFisicoService);
  private readonly ventas = inject(VentaService);
  private readonly ordenes = inject(OrdenCompraService);

  private readonly sources: Readonly<Record<string, DocumentSource>> = {
    RECEPCION: this.operation('recepciones', 'inventario.recepcion.consultar', id => this.recepciones.obtenerPorId(id).pipe(map(d => d.numeroRecepcion))),
    TRANSFERENCIA: this.operation('transferencias', 'inventario.transferencia.consultar', id => this.transferencias.obtenerPorId(id).pipe(map(d => d.numeroTransferencia))),
    PICKING: this.operation('picking', 'inventario.picking.consultar', id => this.pickings.obtenerPorId(id).pipe(map(d => d.numeroOrden))),
    AJUSTE: this.operation('ajustes', 'inventario.ajuste.consultar', id => this.ajustes.obtenerPorId(id).pipe(map(d => d.numeroAjuste))),
    CONTEO_FISICO: this.operation('conteos', 'inventario.conteo.consultar', id => this.conteos.obtenerPorId(id).pipe(map(d => d.numeroConteo))),
    VENTA: {
      action: 'ventas.venta.consultar',
      load: id => this.ventas.obtener(id).pipe(map(d => ({ number: d.numero, commands: ['/ventas', 'ventas', id] }))),
    },
    ORDEN_COMPRA: {
      action: 'compras.orden.consultar',
      load: id => this.ordenes.obtener(id).pipe(map(d => ({ number: d.numero, commands: ['/compras', 'ordenes', id] }))),
    },
  };

  // Movements and conversions have no document screen: only their type is shown.
  hasDocument(type: string): boolean {
    return type in this.sources;
  }

  protected override canFetch(key: DocumentKey): boolean {
    const source = this.sources[key.split(':')[0]];
    return !!source && this.access.can(source.action);
  }

  protected fetch(key: DocumentKey): Observable<DocumentRef> {
    const [type, id] = key.split(':');
    return this.sources[type].load(Number(id));
  }

  private operation(section: string, action: AccionCodigo, number: (id: number) => Observable<string>): DocumentSource {
    return {
      action,
      load: id => number(id).pipe(map(n => ({ number: n, commands: ['/operaciones', section], queryParams: { id } }))),
    };
  }
}
