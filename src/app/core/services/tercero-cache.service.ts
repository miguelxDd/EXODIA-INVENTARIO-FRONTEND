import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { RefCache } from './ref-cache';
import { SessionService } from './session.service';
import { TerceroService } from './tercero.service';

export interface TerceroRef {
  documento: string;
  nombre: string;
}

@Injectable({ providedIn: 'root' })
export class TerceroCacheService extends RefCache<number, TerceroRef> {
  private readonly terceros = inject(TerceroService);
  private readonly access = inject(SessionService);

  protected override canFetch(): boolean {
    return this.access.can('catalogo.tercero.consultar');
  }

  protected fetch(id: number): Observable<TerceroRef> {
    return this.terceros.obtenerPorId(id).pipe(map(t => ({ documento: t.numDocumento, nombre: t.nombre })));
  }
}
