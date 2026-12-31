import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type { Cuadre, PaginaDinero, TipoCuadre } from '@core/models';
import { BaseApiService } from './base-api.service';

export type DecisionDiferencia = 'proponer' | 'aprobar' | 'rechazar' | 'diferir';

@Injectable({ providedIn: 'root' })
export class CuadreService extends BaseApiService {
  private readonly base = `${API.TESORERIA}/cuadres`;

  listar(pagina: number, tamano: number): Observable<PaginaDinero<Cuadre>> {
    return this.get(this.base, { pagina, tamano });
  }

  obtener(id: number): Observable<Cuadre> {
    return this.get(`${this.base}/${id}`);
  }

  crear(body: { tipo: TipoCuadre; desde?: string | null; hasta?: string | null; periodoId?: number | null }, key: string): Observable<Cuadre> {
    return this.postCommand(this.base, body, key);
  }

  ejecutar(id: number): Observable<Cuadre> {
    return this.post(`${this.base}/${id}/ejecutar`, {});
  }

  diferencia(id: number, decision: DecisionDiferencia, motivo?: string): Observable<Cuadre> {
    return this.post(`${this.base}/diferencias/${id}/${decision}`, motivo ? { motivo } : {});
  }

  cerrar(id: number): Observable<Cuadre> {
    return this.post(`${this.base}/${id}/cerrar`, {});
  }

  reabrir(id: number, motivo: string): Observable<Cuadre> {
    return this.post(`${this.base}/${id}/reabrir`, { motivo });
  }
}
