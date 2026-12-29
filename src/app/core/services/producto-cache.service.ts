import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ProductoService } from './producto.service';
import { RefCache } from './ref-cache';
import { SessionService } from './session.service';

export interface ProductoRef {
  sku: string;
  nombre: string;
}

@Injectable({ providedIn: 'root' })
export class ProductoCacheService extends RefCache<number, ProductoRef> {
  private readonly productos = inject(ProductoService);
  private readonly access = inject(SessionService);

  get available(): boolean {
    return this.access.can('catalogo.producto.consultar');
  }

  protected override canFetch(): boolean {
    return this.available;
  }

  protected fetch(id: number): Observable<ProductoRef> {
    return this.productos.obtenerPorId(id).pipe(map(p => ({ sku: p.sku, nombre: p.nombre })));
  }
}
