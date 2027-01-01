import { Injectable, Injector, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { TipoDimension } from '@core/models';
import { BaseApiService, ContabilidadService, SessionService } from '@core/services';

export interface DimensionOpcion {
  readonly id: number;
  readonly codigo: string;
  readonly nombre: string;
}

const PATHS = { CENTRO_COSTO: 'centros-costo', PROYECTO: 'proyectos' } as const;

@Injectable({ providedIn: 'root' })
export class DimensionesCompraService extends BaseApiService {
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);

  allowed(): boolean {
    return this.session.can('compras.solicitud.crear') || this.session.can('contabilidad.plan.consultar');
  }

  /** Active ones, for choosing. */
  opciones(tipo: TipoDimension): Observable<DimensionOpcion[]> {
    return this.get(`${API.CONTABILIDAD}/${PATHS[tipo]}/opciones`);
  }

  /** For naming what a document already carries, which may have been deactivated since. */
  nombres(tipo: TipoDimension): Observable<DimensionOpcion[]> {
    return this.session.can('contabilidad.plan.consultar')
      ? this.injector.get(ContabilidadService).dimensiones(tipo)
      : this.opciones(tipo);
  }
}
