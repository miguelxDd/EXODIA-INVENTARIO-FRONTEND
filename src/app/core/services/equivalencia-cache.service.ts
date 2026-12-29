import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { EquivalenciasProductoResponse, OpcionUnidad } from '@core/models';
import { optionKey } from '@core/utils/unidad-opcion';
import { PresentacionService } from './presentacion.service';
import { RefCache } from './ref-cache';
import { SessionService } from './session.service';

// Provided by each page, so presentations created meanwhile show up on the next visit.
@Injectable()
export class EquivalenciaCacheService extends RefCache<number, EquivalenciasProductoResponse> {
  private readonly presentations = inject(PresentacionService);
  private readonly access = inject(SessionService);

  protected override canFetch(): boolean {
    return this.access.can('catalogo.producto.consultar');
  }

  protected fetch(productoId: number): Observable<EquivalenciasProductoResponse> {
    return this.presentations.equivalencias(productoId);
  }

  baseName(productoId: number): string | null {
    const data = this.entries().get(productoId);
    return data?.opciones.find(o => o.presentacionId == null && o.unidadId === data.unidadBaseId)?.nombre ?? null;
  }

  // Without unit or presentation it is the base one.
  optionName(productoId: number, option: OpcionUnidad): string | null {
    const key = optionKey(option);
    if (key === null) return this.baseName(productoId);
    return this.entries().get(productoId)?.opciones.find(o => optionKey(o) === key)?.nombre ?? null;
  }
}
