import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  AgrupacionCompras, FiltroIndicadores, IndicadorAhorro, IndicadorCiclos, IndicadorComprasAgrupadas, IndicadorDiferencias,
  IndicadorEntregas, IndicadorOrdenesAbiertas,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class IndicadorCompraService extends BaseApiService {
  private readonly root = API.INDICADORES_COMPRAS;

  ciclos(filtro: FiltroIndicadores): Observable<IndicadorCiclos> {
    return this.get<IndicadorCiclos>(`${this.root}/ciclos`, { ...filtro });
  }

  entregas(filtro: FiltroIndicadores): Observable<IndicadorEntregas> {
    return this.get<IndicadorEntregas>(`${this.root}/entregas`, { ...filtro });
  }

  compras(filtro: FiltroIndicadores, agruparPor: AgrupacionCompras): Observable<IndicadorComprasAgrupadas> {
    return this.get<IndicadorComprasAgrupadas>(`${this.root}/compras`, { ...filtro, agruparPor });
  }

  diferencias(filtro: FiltroIndicadores): Observable<IndicadorDiferencias> {
    return this.get<IndicadorDiferencias>(`${this.root}/diferencias-factura`, { ...filtro });
  }

  /** Today's picture: the period does not apply. */
  abiertas({ sucursalId, proveedorId }: FiltroIndicadores): Observable<IndicadorOrdenesAbiertas> {
    return this.get<IndicadorOrdenesAbiertas>(`${this.root}/ordenes-abiertas`, { sucursalId, proveedorId });
  }

  ahorro(filtro: FiltroIndicadores): Observable<IndicadorAhorro> {
    return this.get<IndicadorAhorro>(`${this.root}/ahorro-cotizaciones`, { ...filtro });
  }
}
